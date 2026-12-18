"""
Dashboard aggregation views.
"""
from django.db.models import Count, Sum, Q
from django.utils import timezone
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from drf_spectacular.utils import extend_schema

from apps.core.permissions import IsSystemAdmin, IsPharmacyMember
from apps.inventory.models import Batch, StockMovement, BatchStatus, SystemConfig
from apps.inventory.serializers import StockMovementSerializer


class PharmacyDashboardView(APIView):
    """GET /api/dashboard/pharmacy/ — Aggregated stats for the user's pharmacy."""
    permission_classes = [IsAuthenticated, IsPharmacyMember]

    @extend_schema(tags=["dashboard"])
    def get(self, request):
        user = request.user
        pharmacy = user.get_pharmacy()
        if not pharmacy:
            return Response({
                "assigned": False,
                "pharmacy": None,
                "stats": None,
                "expiry_breakdown": None,
                "stock_by_category": [],
                "recent_movements": [],
            })

        today = timezone.localdate()
        warning_days = pharmacy.expiry_warning_days
        expiry_cutoff = today + timezone.timedelta(days=warning_days)
        week_cutoff = today + timezone.timedelta(days=7)
        month_cutoff = today + timezone.timedelta(days=30)

        batches = Batch.objects.filter(pharmacy=pharmacy)

        stats = batches.aggregate(
            total_batches=Count("id"),
            active_batches=Count("id", filter=Q(status=BatchStatus.ACTIVE)),
            low_stock_items=Count("id", filter=Q(status=BatchStatus.LOW_STOCK)),
            expiring_soon_batches=Count("id", filter=Q(status=BatchStatus.EXPIRING_SOON)),
            expired_batches=Count("id", filter=Q(expiry_date__lt=today, quantity__gt=0)),
            depleted_items=Count("id", filter=Q(status=BatchStatus.DEPLETED)),
        )

        # Unique medicines in active batches
        total_medicines = batches.filter(
            expiry_date__gte=today, quantity__gt=0
        ).values("medicine").distinct().count()

        # Stock value (unit_cost * quantity for non-expired batches)
        value_agg = batches.filter(
            expiry_date__gte=today, quantity__gt=0, unit_cost__isnull=False
        ).aggregate(
            total_value=Sum(
                __import__("django.db.models", fromlist=["F"]).F("unit_cost") *
                __import__("django.db.models", fromlist=["F"]).F("quantity")
            )
        )

        # Expiry breakdown
        expiry_breakdown = {
            "this_week": batches.filter(
                expiry_date__gte=today, expiry_date__lte=week_cutoff, quantity__gt=0
            ).count(),
            "this_month": batches.filter(
                expiry_date__gte=today, expiry_date__lte=month_cutoff, quantity__gt=0
            ).count(),
            "within_warning_window": batches.filter(
                expiry_date__gte=today, expiry_date__lte=expiry_cutoff, quantity__gt=0
            ).count(),
        }

        # Stock by category
        from django.db.models import Sum as DjangoSum
        stock_by_category = (
            batches.filter(expiry_date__gte=today, quantity__gt=0)
            .values("medicine__category__name")
            .annotate(
                usable_quantity=DjangoSum("quantity"),
                batch_count=Count("id"),
            )
            .order_by("-usable_quantity")
        )
        category_data = [
            {
                "category": item["medicine__category__name"] or "Uncategorized",
                "usable_quantity": item["usable_quantity"] or 0,
                "batch_count": item["batch_count"],
            }
            for item in stock_by_category
        ]

        # Recent movements (last 10)
        recent_movements = (
            StockMovement.objects.filter(pharmacy=pharmacy)
            .select_related("medicine", "batch", "performed_by")
            .order_by("-created_at")[:10]
        )

        return Response({
            "pharmacy": {"id": str(pharmacy.pk), "name": pharmacy.name},
            "stats": {
                "total_medicines": total_medicines,
                "total_batches": stats["total_batches"],
                "active_batches": stats["active_batches"],
                "expired_batches": stats["expired_batches"],
                "expiring_soon_batches": stats["expiring_soon_batches"],
                "low_stock_items": stats["low_stock_items"],
                "depleted_items": stats["depleted_items"],
                "total_usable_stock_value": str(value_agg["total_value"] or 0),
            },
            "expiry_breakdown": expiry_breakdown,
            "stock_by_category": category_data,
            "recent_movements": StockMovementSerializer(recent_movements, many=True).data,
        })


class SystemDashboardView(APIView):
    """GET /api/dashboard/system/ — System-wide ERP stats for system admins."""
    permission_classes = [IsAuthenticated, IsSystemAdmin]

    @extend_schema(tags=["dashboard"])
    def get(self, request):
        from decimal import Decimal
        from django.db.models import F
        from django.db.models.functions import TruncDate
        from apps.pharmacies.models import Pharmacy
        from apps.medicines.models import Medicine, Category
        from apps.accounts.models import User
        from apps.sales.models import SaleInvoice, PaymentStatus
        from apps.procurement.models import PurchaseOrder, POStatus
        from apps.transfers.models import StockTransfer, TransferStatus
        from apps.audit.models import AuditLog
        from apps.audit.serializers import AuditLogSerializer

        today = timezone.localdate()
        month_ago = today - timezone.timedelta(days=30)
        two_weeks_ago = today - timezone.timedelta(days=14)

        total_stock_value = (
            Batch.objects.filter(expiry_date__gte=today, quantity__gt=0, unit_cost__isnull=False)
            .aggregate(val=Sum(F("quantity") * F("unit_cost")))["val"]
            or Decimal("0.00")
        )

        sales_30d = SaleInvoice.objects.filter(created_at__date__gte=month_ago).exclude(
            payment_status=PaymentStatus.REFUNDED
        )
        revenue_30d = sales_30d.aggregate(total=Sum("total_amount"))["total"] or Decimal("0.00")

        # Per-pharmacy breakdown
        pharmacy_breakdown = []
        for ph in Pharmacy.objects.all().order_by("name"):
            ph_batches = Batch.objects.filter(pharmacy=ph)
            ph_val = (
                ph_batches.filter(expiry_date__gte=today, quantity__gt=0, unit_cost__isnull=False)
                .aggregate(val=Sum(F("quantity") * F("unit_cost")))["val"]
                or Decimal("0.00")
            )
            ph_rev = (
                sales_30d.filter(pharmacy=ph).aggregate(total=Sum("total_amount"))["total"]
                or Decimal("0.00")
            )
            pharmacy_breakdown.append({
                "id": str(ph.pk),
                "name": ph.name,
                "city": ph.city,
                "is_active": ph.is_active,
                "active_batches": ph_batches.filter(status=BatchStatus.ACTIVE).count(),
                "expiring_soon": ph_batches.filter(status=BatchStatus.EXPIRING_SOON).count(),
                "expired": ph_batches.filter(expiry_date__lt=today, quantity__gt=0).count(),
                "low_stock": ph_batches.filter(status=BatchStatus.LOW_STOCK).count(),
                "stock_value": str(ph_val),
                "revenue_30d": str(ph_rev),
            })

        revenue_trend = [
            {"date": str(r["day"]), "revenue": float(r["total"] or 0)}
            for r in (
                SaleInvoice.objects.filter(created_at__date__gte=two_weeks_ago)
                .exclude(payment_status=PaymentStatus.REFUNDED)
                .annotate(day=TruncDate("created_at"))
                .values("day")
                .annotate(total=Sum("total_amount"))
                .order_by("day")
            )
        ]

        recent_audit = AuditLog.objects.select_related("user").order_by("-created_at")[:8]

        return Response({
            "total_pharmacies": Pharmacy.objects.filter(is_active=True).count(),
            "inactive_pharmacies": Pharmacy.objects.filter(is_active=False).count(),
            "total_medicines": Medicine.objects.filter(is_active=True).count(),
            "total_categories": Category.objects.filter(is_active=True).count(),
            "total_users": User.objects.filter(is_active=True).count(),
            "inactive_users": User.objects.filter(is_active=False).count(),
            "total_batches": Batch.objects.count(),
            "system_low_stock": Batch.objects.filter(status=BatchStatus.LOW_STOCK).count(),
            "system_expired": Batch.objects.filter(expiry_date__lt=today, quantity__gt=0).count(),
            "system_expiring_soon": Batch.objects.filter(status=BatchStatus.EXPIRING_SOON).count(),
            "total_network_stock_value": str(total_stock_value),
            "total_network_revenue_30d": str(revenue_30d),
            "pending_corrections": StockMovement.objects.filter(is_approved=False).count(),
            "pending_purchase_orders": PurchaseOrder.objects.filter(
                status__in=[POStatus.SUBMITTED, POStatus.APPROVED]
            ).count(),
            "pending_transfers": StockTransfer.objects.filter(
                status__in=[TransferStatus.REQUESTED, TransferStatus.IN_TRANSIT]
            ).count(),
            "pharmacy_breakdown": pharmacy_breakdown,
            "revenue_trend": revenue_trend,
            "recent_audit_logs": AuditLogSerializer(recent_audit, many=True).data,
        })


class AlertsFeedView(APIView):
    """GET /api/dashboard/alerts/ — Unified ERP notifications feed."""
    permission_classes = [IsAuthenticated, IsPharmacyMember]

    @extend_schema(tags=["dashboard"])
    def get(self, request):
        from apps.procurement.models import PurchaseOrder, POStatus
        from apps.transfers.models import StockTransfer, TransferStatus

        user = request.user
        today = timezone.localdate()
        if user.role == "system_admin":
            ph_filter = Q()
            tr_filter = Q()
            warning_days = SystemConfig.get().expiry_warning_days
        else:
            pharmacy_ids = user.get_pharmacy_ids()
            ph_filter = Q(pharmacy_id__in=pharmacy_ids)
            tr_filter = Q(from_pharmacy_id__in=pharmacy_ids) | Q(to_pharmacy_id__in=pharmacy_ids)
            ph = user.get_pharmacy()
            warning_days = ph.expiry_warning_days if ph else SystemConfig.get().expiry_warning_days

        cutoff = today + timezone.timedelta(days=warning_days)

        expired_count = Batch.objects.filter(ph_filter, expiry_date__lt=today, quantity__gt=0).count()
        expiring_count = Batch.objects.filter(ph_filter, expiry_date__gte=today, expiry_date__lte=cutoff, quantity__gt=0).count()
        low_stock_count = Batch.objects.filter(ph_filter, status=BatchStatus.LOW_STOCK).count()
        pending_corrections = StockMovement.objects.filter(ph_filter, is_approved=False).count()
        pending_pos = PurchaseOrder.objects.filter(ph_filter, status__in=[POStatus.SUBMITTED, POStatus.APPROVED]).count()
        pending_transfers = StockTransfer.objects.filter(tr_filter, status__in=[TransferStatus.REQUESTED, TransferStatus.IN_TRANSIT]).count()

        alerts = []
        if expired_count > 0:
            alerts.append({
                "id": "expired",
                "severity": "critical",
                "title": f"{expired_count} expired batch(es) in stock",
                "description": "Remove expired stock immediately to maintain compliance.",
                "to": "/dashboard/expiry",
            })
        if expiring_count > 0:
            alerts.append({
                "id": "expiring",
                "severity": "warning",
                "title": f"{expiring_count} batch(es) expiring within {warning_days} days",
                "description": "Prioritize FEFO dispensing or inter-pharmacy transfer.",
                "to": "/dashboard/expiry",
            })
        if low_stock_count > 0:
            alerts.append({
                "id": "low_stock",
                "severity": "warning",
                "title": f"{low_stock_count} low-stock batch(es) below threshold",
                "description": "Generate purchase orders from reorder suggestions.",
                "to": "/dashboard/alerts",
            })
        if pending_corrections > 0:
            alerts.append({
                "id": "corrections",
                "severity": "info",
                "title": f"{pending_corrections} stock correction(s) awaiting approval",
                "description": "Review and approve pending inventory adjustments.",
                "to": "/dashboard/movements",
            })
        if pending_pos > 0:
            alerts.append({
                "id": "pos",
                "severity": "info",
                "title": f"{pending_pos} active purchase order(s)",
                "description": "Approve or receive incoming supplier deliveries.",
                "to": "/dashboard/procurement/orders",
            })
        if pending_transfers > 0:
            alerts.append({
                "id": "transfers",
                "severity": "info",
                "title": f"{pending_transfers} pending stock transfer(s)",
                "description": "Dispatch or confirm receipt of inter-pharmacy transfers.",
                "to": "/dashboard/transfers",
            })

        return Response({
            "total_alerts": len(alerts),
            "counts": {
                "expired": expired_count,
                "expiring": expiring_count,
                "low_stock": low_stock_count,
                "pending_corrections": pending_corrections,
                "pending_pos": pending_pos,
                "pending_transfers": pending_transfers,
            },
            "alerts": alerts,
        })
