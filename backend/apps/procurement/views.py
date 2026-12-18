"""
Procurement views: Suppliers and Purchase Orders.
"""
from django.db.models import Q, Sum
from django.utils import timezone
from rest_framework import viewsets, status, filters
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from django_filters.rest_framework import DjangoFilterBackend
from drf_spectacular.utils import extend_schema

from apps.core.permissions import IsPharmacyAdmin, IsPharmacyMember
from apps.inventory.models import Batch
from apps.pharmacies.models import Pharmacy, PharmacyMedicine
from .models import Supplier, PurchaseOrder, POStatus
from .serializers import SupplierSerializer, PurchaseOrderSerializer, POReceiveSerializer
from .services import receive_purchase_order


class SupplierViewSet(viewsets.ModelViewSet):
    """CRUD for suppliers. Pharmacy members can read; pharmacy/system admins can write."""
    serializer_class = SupplierSerializer
    filter_backends = [DjangoFilterBackend, filters.SearchFilter, filters.OrderingFilter]
    filterset_fields = ["is_active", "city"]
    search_fields = ["name", "code", "contact_person", "phone"]
    ordering_fields = ["name", "rating", "created_at"]
    ordering = ["name"]

    def get_permissions(self):
        if self.action in ["list", "retrieve"]:
            return [IsAuthenticated(), IsPharmacyMember()]
        return [IsAuthenticated(), IsPharmacyAdmin()]

    def get_queryset(self):
        user = self.request.user
        qs = Supplier.objects.select_related("pharmacy")
        if user.role == "system_admin":
            return qs
        pharmacy_ids = user.get_pharmacy_ids()
        return qs.filter(Q(pharmacy__isnull=True) | Q(pharmacy_id__in=pharmacy_ids))

    def perform_create(self, serializer):
        user = self.request.user
        if user.role == "system_admin":
            serializer.save()
        else:
            pharmacy = user.get_pharmacy()
            if not pharmacy:
                raise ValidationError("You are not assigned to a pharmacy.")
            serializer.save(pharmacy=pharmacy)

    def perform_destroy(self, instance):
        instance.is_active = False
        instance.save(update_fields=["is_active"])


class PurchaseOrderViewSet(viewsets.ModelViewSet):
    """Purchase Order lifecycle: draft -> submitted -> approved -> partially_received/received."""
    serializer_class = PurchaseOrderSerializer
    filter_backends = [DjangoFilterBackend, filters.SearchFilter, filters.OrderingFilter]
    filterset_fields = ["status", "supplier"]
    search_fields = ["po_number", "supplier__name", "notes"]
    ordering_fields = ["order_date", "created_at"]
    ordering = ["-created_at"]

    def get_permissions(self):
        if self.action in ["approve", "cancel", "destroy"]:
            return [IsAuthenticated(), IsPharmacyAdmin()]
        return [IsAuthenticated(), IsPharmacyMember()]

    def get_queryset(self):
        user = self.request.user
        qs = PurchaseOrder.objects.select_related(
            "pharmacy", "supplier", "created_by", "approved_by"
        ).prefetch_related("items__medicine")
        if user.role == "system_admin":
            pharmacy_param = self.request.query_params.get("pharmacy")
            if pharmacy_param:
                qs = qs.filter(pharmacy_id=pharmacy_param)
            return qs
        pharmacy_ids = user.get_pharmacy_ids()
        return qs.filter(pharmacy_id__in=pharmacy_ids)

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
        serializer.save(pharmacy=pharmacy, created_by=user)

    @extend_schema(tags=["procurement"])
    @action(detail=True, methods=["post"], url_path="submit")
    def submit(self, request, pk=None):
        po = self.get_object()
        if po.status != POStatus.DRAFT:
            raise ValidationError("Only draft purchase orders can be submitted.")
        po.status = POStatus.SUBMITTED
        po.save(update_fields=["status", "updated_at"])
        return Response(PurchaseOrderSerializer(po).data)

    @extend_schema(tags=["procurement"])
    @action(detail=True, methods=["post"], url_path="approve")
    def approve(self, request, pk=None):
        po = self.get_object()
        if po.status not in (POStatus.DRAFT, POStatus.SUBMITTED):
            raise ValidationError("Only draft or submitted purchase orders can be approved.")
        po.status = POStatus.APPROVED
        po.approved_by = request.user
        po.approved_at = timezone.now()
        po.save(update_fields=["status", "approved_by", "approved_at", "updated_at"])
        return Response(PurchaseOrderSerializer(po).data)

    @extend_schema(tags=["procurement"])
    @action(detail=True, methods=["post"], url_path="cancel")
    def cancel(self, request, pk=None):
        po = self.get_object()
        if po.status in (POStatus.RECEIVED, POStatus.PARTIALLY_RECEIVED):
            raise ValidationError("Cannot cancel a purchase order that has already received stock.")
        po.status = POStatus.CANCELLED
        po.save(update_fields=["status", "updated_at"])
        return Response(PurchaseOrderSerializer(po).data)

    @extend_schema(request=POReceiveSerializer, tags=["procurement"])
    @action(detail=True, methods=["post"], url_path="receive")
    def receive(self, request, pk=None):
        po = self.get_object()
        serializer = POReceiveSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        updated_po, created_batches = receive_purchase_order(
            po_id=str(po.pk),
            received_items=serializer.validated_data["items"],
            user=request.user,
        )
        return Response({
            "purchase_order": PurchaseOrderSerializer(updated_po).data,
            "batches_created": len(created_batches),
        })

    @extend_schema(tags=["procurement"])
    @action(detail=False, methods=["get"], url_path="suggest-reorder")
    def suggest_reorder(self, request):
        """Suggest medicines below threshold for quick PO drafting."""
        user = request.user
        today = timezone.localdate()
        if user.role == "system_admin":
            pharmacy_id = request.query_params.get("pharmacy")
            pm_qs = PharmacyMedicine.objects.filter(minimum_stock_threshold__gt=0, is_tracked=True)
            if pharmacy_id:
                pm_qs = pm_qs.filter(pharmacy_id=pharmacy_id)
        else:
            pm_qs = PharmacyMedicine.objects.filter(
                pharmacy_id__in=user.get_pharmacy_ids(),
                minimum_stock_threshold__gt=0,
                is_tracked=True,
            )

        suggestions = []
        for pm in pm_qs.select_related("pharmacy", "medicine"):
            usable = (
                Batch.objects.filter(
                    pharmacy=pm.pharmacy,
                    medicine=pm.medicine,
                    expiry_date__gte=today,
                    quantity__gt=0,
                ).aggregate(total=Sum("quantity"))["total"] or 0
            )
            if usable <= pm.minimum_stock_threshold:
                suggested_qty = max(pm.minimum_stock_threshold * 2 - usable, 10)
                suggestions.append({
                    "pharmacy_id": str(pm.pharmacy_id),
                    "pharmacy_name": pm.pharmacy.name,
                    "medicine_id": str(pm.medicine_id),
                    "medicine_name": pm.medicine.generic_name,
                    "strength": pm.medicine.strength,
                    "usable_quantity": usable,
                    "minimum_threshold": pm.minimum_stock_threshold,
                    "suggested_order_qty": suggested_qty,
                })
        return Response({"count": len(suggestions), "results": suggestions})
