"""
Views for inter-pharmacy stock transfers.
"""
from django.db.models import Q
from rest_framework import viewsets, mixins, status, filters
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from django_filters.rest_framework import DjangoFilterBackend
from drf_spectacular.utils import extend_schema

from apps.core.permissions import IsPharmacyAdmin, IsPharmacyMember
from .models import StockTransfer, TransferStatus
from .serializers import StockTransferSerializer, StockTransferCreateSerializer
from .services import dispatch_transfer, complete_transfer, reject_or_cancel_transfer


class StockTransferViewSet(
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    mixins.CreateModelMixin,
    viewsets.GenericViewSet,
):
    filter_backends = [DjangoFilterBackend, filters.SearchFilter, filters.OrderingFilter]
    filterset_fields = ["status", "from_pharmacy", "to_pharmacy"]
    search_fields = ["transfer_number", "from_pharmacy__name", "to_pharmacy__name", "notes"]
    ordering = ["-requested_at"]

    def get_permissions(self):
        if self.action in ["dispatch_action", "reject"]:
            return [IsAuthenticated(), IsPharmacyAdmin()]
        return [IsAuthenticated(), IsPharmacyMember()]

    def get_serializer_class(self):
        if self.action == "create":
            return StockTransferCreateSerializer
        return StockTransferSerializer

    def get_queryset(self):
        user = self.request.user
        qs = StockTransfer.objects.select_related(
            "from_pharmacy", "to_pharmacy", "requested_by", "approved_by", "completed_by"
        ).prefetch_related("items__medicine", "items__source_batch", "items__destination_batch")
        if user.role == "system_admin":
            return qs
        pharmacy_ids = user.get_pharmacy_ids()
        return qs.filter(Q(from_pharmacy_id__in=pharmacy_ids) | Q(to_pharmacy_id__in=pharmacy_ids))

    @extend_schema(request=StockTransferCreateSerializer, responses=StockTransferSerializer, tags=["transfers"])
    def create(self, request, *args, **kwargs):
        serializer = StockTransferCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        transfer = serializer.save(requested_by=request.user)
        return Response(StockTransferSerializer(transfer).data, status=status.HTTP_201_CREATED)

    @extend_schema(tags=["transfers"])
    @action(detail=True, methods=["post"], url_path="dispatch")
    def dispatch_action(self, request, pk=None):
        transfer = self.get_object()
        if request.user.role != "system_admin":
            if str(transfer.from_pharmacy_id) not in [str(pid) for pid in request.user.get_pharmacy_ids()]:
                return Response(
                    {"error": {"code": "permission_denied", "message": "Only the source pharmacy admin can dispatch."}},
                    status=status.HTTP_403_FORBIDDEN,
                )
        updated = dispatch_transfer(str(transfer.pk), request.user)
        return Response(StockTransferSerializer(updated).data)

    @extend_schema(tags=["transfers"])
    @action(detail=True, methods=["post"], url_path="complete")
    def complete(self, request, pk=None):
        transfer = self.get_object()
        if request.user.role != "system_admin":
            if str(transfer.to_pharmacy_id) not in [str(pid) for pid in request.user.get_pharmacy_ids()]:
                return Response(
                    {"error": {"code": "permission_denied", "message": "Only the destination pharmacy can receive this transfer."}},
                    status=status.HTTP_403_FORBIDDEN,
                )
        updated = complete_transfer(str(transfer.pk), request.user)
        return Response(StockTransferSerializer(updated).data)

    @extend_schema(tags=["transfers"])
    @action(detail=True, methods=["post"], url_path="reject")
    def reject(self, request, pk=None):
        transfer = self.get_object()
        updated = reject_or_cancel_transfer(str(transfer.pk), TransferStatus.REJECTED, request.user)
        return Response(StockTransferSerializer(updated).data)

    @extend_schema(tags=["transfers"])
    @action(detail=True, methods=["post"], url_path="cancel")
    def cancel(self, request, pk=None):
        transfer = self.get_object()
        updated = reject_or_cancel_transfer(str(transfer.pk), TransferStatus.CANCELLED, request.user)
        return Response(StockTransferSerializer(updated).data)
