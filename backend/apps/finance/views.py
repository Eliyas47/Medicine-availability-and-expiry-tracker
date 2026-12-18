"""
Finance views: Expense CRUD and P&L Financial Summary.
"""
from decimal import Decimal
from django.db.models import Sum, F, Count, Q
from django.db.models.functions import TruncDate
from django.utils import timezone
from rest_framework import viewsets, filters
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from django_filters.rest_framework import DjangoFilterBackend
from drf_spectacular.utils import extend_schema

from apps.core.permissions import IsPharmacyAdmin, IsPharmacyMember
from apps.inventory.models import Batch
from apps.pharmacies.models import Pharmacy
from apps.procurement.models import PurchaseOrder, POStatus
from apps.sales.models import SaleInvoice, SaleInvoiceItem, PaymentStatus
from .models import Expense
from .serializers import ExpenseSerializer


class ExpenseViewSet(viewsets.ModelViewSet):
    serializer_class = ExpenseSerializer
    filter_backends = [DjangoFilterBackend, filters.SearchFilter, filters.OrderingFilter]
    filterset_fields = ["category", "is_approved"]
    search_fields = ["title", "vendor_name", "reference_number", "notes"]
    ordering_fields = ["expense_date", "amount", "created_at"]
    ordering = ["-expense_date", "-created_at"]

    def get_permissions(self):
        if self.action in ["destroy", "update", "partial_update"]:
            return [IsAuthenticated(), IsPharmacyAdmin()]
        return [IsAuthenticated(), IsPharmacyMember()]

    def get_queryset(self):
        user = self.request.user
        qs = Expense.objects.select_related("pharmacy", "recorded_by")
        if user.role == "system_admin":
            pharmacy_param = self.request.query_params.get("pharmacy")
            if pharmacy_param:
                qs = qs.filter(pharmacy_id=pharmacy_param)
        else:
            qs = qs.filter(pharmacy_id__in=user.get_pharmacy_ids())

        date_from = self.request.query_params.get("date_from")
        date_to = self.request.query_params.get("date_to")
        if date_from:
            qs = qs.filter(expense_date__gte=date_from)
        if date_to:
            qs = qs.filter(expense_date__lte=date_to)
        return qs

    def perform_create(self, serializer):
        user = self.request.user
        if user.role == "system_admin":
            pharmacy_id = self.request.data.get("pharmacy")
            if not pharmacy_id:
                raise ValidationError({"pharmacy": "System admin must specify a pharmacy."})
            pharmacy = Pharmacy.objects.get(pk=pharmacy_id)
        else:
            pharmacy = user.get_pharmacy()
            if not pharmacy:
                raise ValidationError("You are not assigned to a pharmacy.")
        serializer.save(pharmacy=pharmacy, recorded_by=user)


class FinanceSummaryView(APIView):
    """GET /api/finance/summary/ — Revenue, COGS, Expenses, Inventory Valuation, Profit & Trend."""
    permission_classes = [IsAuthenticated, IsPharmacyMember]

    @extend_schema(tags=["finance"])
    def get(self, request):
        user = request.user
        today = timezone.localdate()
        days = int(request.query_params.get("days", 30))
        since = today - timezone.timedelta(days=days)

        if user.role == "system_admin":
            pharmacy_id = request.query_params.get("pharmacy")
            ph_filter = Q(pharmacy_id=pharmacy_id) if pharmacy_id else Q()
            inv_filter = Q(invoice__pharmacy_id=pharmacy_id) if pharmacy_id else Q()
        else:
            pharmacy_ids = user.get_pharmacy_ids()
            ph_filter = Q(pharmacy_id__in=pharmacy_ids)
            inv_filter = Q(invoice__pharmacy_id__in=pharmacy_ids)

        sales_qs = SaleInvoice.objects.filter(ph_filter, created_at__date__gte=since).exclude(
            payment_status=PaymentStatus.REFUNDED
        )
        gross_revenue = sales_qs.aggregate(total=Sum("total_amount"))["total"] or Decimal("0.00")
        total_discounts = sales_qs.aggregate(total=Sum("discount_amount"))["total"] or Decimal("0.00")
        total_tax = sales_qs.aggregate(total=Sum("tax_amount"))["total"] or Decimal("0.00")
        invoice_count = sales_qs.count()

        # COGS from sold batch unit_cost
        cogs_agg = (
            SaleInvoiceItem.objects.filter(
                inv_filter,
                invoice__created_at__date__gte=since,
                batch__unit_cost__isnull=False,
            )
            .exclude(invoice__payment_status=PaymentStatus.REFUNDED)
            .aggregate(total=Sum(F("quantity") * F("batch__unit_cost")))
        )
        cogs = cogs_agg["total"] or Decimal("0.00")

        # Operating expenses
        expenses_qs = Expense.objects.filter(ph_filter, expense_date__gte=since, is_approved=True)
        total_expenses = expenses_qs.aggregate(total=Sum("amount"))["total"] or Decimal("0.00")

        expense_by_category = [
            {
                "category": r["category"],
                "total": str(r["total"] or 0),
                "count": r["count"],
            }
            for r in expenses_qs.values("category").annotate(total=Sum("amount"), count=Count("id")).order_by("-total")
        ]

        # Procurement spend (approved/received POs in period)
        po_qs = PurchaseOrder.objects.filter(
            ph_filter,
            order_date__gte=since,
            status__in=[POStatus.APPROVED, POStatus.PARTIALLY_RECEIVED, POStatus.RECEIVED],
        ).prefetch_related("items")
        procurement_spend = sum((po.total_amount for po in po_qs), Decimal("0.00"))

        # Inventory valuation & expired loss
        usable_val = (
            Batch.objects.filter(ph_filter, expiry_date__gte=today, quantity__gt=0, unit_cost__isnull=False)
            .aggregate(total=Sum(F("quantity") * F("unit_cost")))["total"]
            or Decimal("0.00")
        )
        expired_loss = (
            Batch.objects.filter(ph_filter, expiry_date__lt=today, quantity__gt=0, unit_cost__isnull=False)
            .aggregate(total=Sum(F("quantity") * F("unit_cost")))["total"]
            or Decimal("0.00")
        )

        gross_profit = gross_revenue - cogs
        net_profit = gross_profit - total_expenses

        # Daily revenue vs expense trend
        daily_sales = {
            str(r["day"]): float(r["total"] or 0)
            for r in sales_qs.annotate(day=TruncDate("created_at")).values("day").annotate(total=Sum("total_amount"))
        }
        daily_expenses = {
            str(r["expense_date"]): float(r["total"] or 0)
            for r in expenses_qs.values("expense_date").annotate(total=Sum("amount"))
        }
        all_days = sorted(set(daily_sales.keys()) | set(daily_expenses.keys()))
        cashflow_trend = [
            {
                "date": d,
                "revenue": daily_sales.get(d, 0.0),
                "expenses": daily_expenses.get(d, 0.0),
            }
            for d in all_days
        ]

        return Response({
            "period_days": days,
            "gross_revenue": str(gross_revenue),
            "cogs": str(cogs),
            "gross_profit": str(gross_profit),
            "operating_expenses": str(total_expenses),
            "net_profit": str(net_profit),
            "total_discounts": str(total_discounts),
            "total_tax": str(total_tax),
            "invoice_count": invoice_count,
            "procurement_spend": str(procurement_spend),
            "usable_inventory_value": str(usable_val),
            "expired_stock_loss_value": str(expired_loss),
            "expense_by_category": expense_by_category,
            "cashflow_trend": cashflow_trend,
        })
