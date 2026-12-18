"""
Views for Customers and POS Sale Invoices.
"""
from django.db.models import Sum, Count
from django.utils import timezone
from rest_framework import viewsets, mixins, status, filters
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from django_filters.rest_framework import DjangoFilterBackend
from drf_spectacular.utils import extend_schema

from apps.core.permissions import IsPharmacyAdmin, IsPharmacyMember
from apps.pharmacies.models import Pharmacy
from .models import Customer, SaleInvoice, PaymentStatus
from .serializers import (
    CustomerSerializer,
    SaleInvoiceSerializer,
    SaleInvoiceCreateSerializer,
)
from .services import create_sale_invoice, refund_sale_invoice


class CustomerViewSet(viewsets.ModelViewSet):
    serializer_class = CustomerSerializer
    filter_backends = [DjangoFilterBackend, filters.SearchFilter, filters.OrderingFilter]
    filterset_fields = ["is_active"]
    search_fields = ["full_name", "phone", "email"]
    ordering = ["full_name"]

    def get_permissions(self):
        return [IsAuthenticated(), IsPharmacyMember()]

    def get_queryset(self):
        user = self.request.user
        qs = Customer.objects.select_related("pharmacy")
        if user.role == "system_admin":
            pharmacy_param = self.request.query_params.get("pharmacy")
            if pharmacy_param:
                qs = qs.filter(pharmacy_id=pharmacy_param)
            return qs
        return qs.filter(pharmacy_id__in=user.get_pharmacy_ids())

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
        serializer.save(pharmacy=pharmacy)

    def perform_destroy(self, instance):
        instance.is_active = False
        instance.save(update_fields=["is_active"])


class SaleInvoiceViewSet(
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    mixins.CreateModelMixin,
    viewsets.GenericViewSet,
):
    """POS / Dispensing Invoices."""
    filter_backends = [DjangoFilterBackend, filters.SearchFilter, filters.OrderingFilter]
    filterset_fields = ["sale_type", "payment_method", "payment_status"]
    search_fields = ["invoice_number", "customer_name", "prescription_number"]
    ordering_fields = ["created_at", "total_amount"]
    ordering = ["-created_at"]

    def get_permissions(self):
        if self.action == "refund":
            return [IsAuthenticated(), IsPharmacyAdmin()]
        return [IsAuthenticated(), IsPharmacyMember()]

    def get_serializer_class(self):
        if self.action == "create":
            return SaleInvoiceCreateSerializer
        return SaleInvoiceSerializer

    def get_queryset(self):
        user = self.request.user
        qs = SaleInvoice.objects.select_related(
            "pharmacy", "customer", "created_by"
        ).prefetch_related("items__medicine", "items__batch")
        if user.role == "system_admin":
            pharmacy_param = self.request.query_params.get("pharmacy")
            if pharmacy_param:
                qs = qs.filter(pharmacy_id=pharmacy_param)
        else:
            qs = qs.filter(pharmacy_id__in=user.get_pharmacy_ids())

        date_from = self.request.query_params.get("date_from")
        date_to = self.request.query_params.get("date_to")
        if date_from:
            qs = qs.filter(created_at__date__gte=date_from)
        if date_to:
            qs = qs.filter(created_at__date__lte=date_to)
        return qs

    @extend_schema(request=SaleInvoiceCreateSerializer, responses=SaleInvoiceSerializer, tags=["sales"])
    def create(self, request, *args, **kwargs):
        serializer = SaleInvoiceCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        user = request.user
        if user.role == "system_admin":
            pharmacy_id = data.get("pharmacy")
            if not pharmacy_id:
                raise ValidationError({"pharmacy": "System admin must specify a pharmacy."})
            pharmacy = Pharmacy.objects.get(pk=pharmacy_id)
        else:
            pharmacy = user.get_pharmacy()
            if not pharmacy:
                raise ValidationError("You are not assigned to a pharmacy.")

        invoice = create_sale_invoice(
            pharmacy=pharmacy,
            user=user,
            items_payload=data["items"],
            customer=data.get("customer"),
            customer_name=data.get("customer_name", "Walk-in Customer"),
            sale_type=data["sale_type"],
            prescription_number=data.get("prescription_number", ""),
            payment_method=data["payment_method"],
            payment_status=data["payment_status"],
            discount_amount=data["discount_amount"],
            tax_amount=data["tax_amount"],
            notes=data.get("notes", ""),
        )
        return Response(SaleInvoiceSerializer(invoice).data, status=status.HTTP_201_CREATED)

    @extend_schema(tags=["sales"])
    @action(detail=True, methods=["post"], url_path="refund")
    def refund(self, request, pk=None):
        invoice = self.get_object()
        updated = refund_sale_invoice(str(invoice.pk), request.user)
        return Response(SaleInvoiceSerializer(updated).data)

    @extend_schema(tags=["sales"])
    @action(detail=False, methods=["get"], url_path="summary")
    def summary(self, request):
        today = timezone.localdate()
        month_start = today - timezone.timedelta(days=30)
        qs = self.get_queryset().exclude(payment_status=PaymentStatus.REFUNDED)

        today_agg = qs.filter(created_at__date=today).aggregate(
            revenue=Sum("total_amount"),
            count=Count("id"),
        )
        month_agg = qs.filter(created_at__date__gte=month_start).aggregate(
            revenue=Sum("total_amount"),
            count=Count("id"),
        )
        by_method = list(
            qs.filter(created_at__date__gte=month_start)
            .values("payment_method")
            .annotate(total=Sum("total_amount"), count=Count("id"))
            .order_by("-total")
        )
        return Response({
            "today_revenue": str(today_agg["revenue"] or 0),
            "today_invoices": today_agg["count"] or 0,
            "month_revenue": str(month_agg["revenue"] or 0),
            "month_invoices": month_agg["count"] or 0,
            "by_payment_method": [
                {"method": r["payment_method"], "total": str(r["total"] or 0), "count": r["count"]}
                for r in by_method
            ],
        })
