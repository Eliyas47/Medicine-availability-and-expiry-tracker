"""
Atomic inter-pharmacy transfer workflow services.
"""
from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from apps.inventory.models import Batch, StockMovement, MovementType
from apps.inventory.services import perform_movement, compute_batch_status
from .models import StockTransfer, TransferStatus


@transaction.atomic
def dispatch_transfer(transfer_id: str, user) -> StockTransfer:
    """
    Approve & dispatch a requested transfer: deducts stock from source batches.
    """
    transfer = StockTransfer.objects.select_for_update().prefetch_related(
        "items__source_batch", "items__medicine"
    ).get(pk=transfer_id)

    if transfer.status != TransferStatus.REQUESTED:
        raise ValidationError(f"Only requested transfers can be dispatched (current: {transfer.status}).")

    for item in transfer.items.all():
        perform_movement(
            batch_id=str(item.source_batch_id),
            quantity=-item.quantity,
            movement_type=MovementType.TRANSFER_OUT,
            user=user,
            unit_price=item.source_batch.unit_cost,
            reference_number=transfer.transfer_number,
            notes=f"Transfer out to {transfer.to_pharmacy.name}",
        )

    transfer.status = TransferStatus.IN_TRANSIT
    transfer.approved_by = user
    transfer.dispatched_at = timezone.now()
    transfer.save(update_fields=["status", "approved_by", "dispatched_at"])
    return transfer


@transaction.atomic
def complete_transfer(transfer_id: str, user) -> StockTransfer:
    """
    Complete an in_transit transfer at the destination pharmacy:
    creates destination batch (preserving expiry date & cost) + TRANSFER_IN movement.
    """
    transfer = StockTransfer.objects.select_for_update().select_related(
        "from_pharmacy", "to_pharmacy"
    ).prefetch_related("items__source_batch", "items__medicine").get(pk=transfer_id)

    if transfer.status != TransferStatus.IN_TRANSIT:
        raise ValidationError(f"Only in-transit transfers can be received (current: {transfer.status}).")

    today = timezone.localdate()
    for item in transfer.items.all():
        src = item.source_batch
        dest_batch_num = f"{src.batch_number}-TRF-{transfer.transfer_number[-4:]}"
        # Ensure uniqueness if repeated
        if Batch.objects.filter(pharmacy=transfer.to_pharmacy, batch_number=dest_batch_num).exists():
            dest_batch_num = f"{dest_batch_num}-{str(item.pk)[:4]}"

        dest_batch = Batch(
            pharmacy=transfer.to_pharmacy,
            medicine=item.medicine,
            batch_number=dest_batch_num,
            quantity=item.quantity,
            received_date=today,
            expiry_date=src.expiry_date,
            supplier=f"Transfer from {transfer.from_pharmacy.name}",
            unit_cost=src.unit_cost,
            notes=f"Received via {transfer.transfer_number} (src batch {src.batch_number})",
            created_by=user,
        )
        dest_batch.status = compute_batch_status(
            dest_batch, warning_days=transfer.to_pharmacy.expiry_warning_days
        )
        dest_batch.save()

        StockMovement.objects.create(
            pharmacy=transfer.to_pharmacy,
            medicine=item.medicine,
            batch=dest_batch,
            movement_type=MovementType.TRANSFER_IN,
            quantity=item.quantity,
            unit_price=src.unit_cost,
            reference_number=transfer.transfer_number,
            notes=f"Transfer in from {transfer.from_pharmacy.name}",
            performed_by=user,
            is_approved=True,
        )

        item.destination_batch = dest_batch
        item.save(update_fields=["destination_batch"])

    transfer.status = TransferStatus.COMPLETED
    transfer.completed_by = user
    transfer.completed_at = timezone.now()
    transfer.save(update_fields=["status", "completed_by", "completed_at"])
    return transfer


@transaction.atomic
def reject_or_cancel_transfer(transfer_id: str, new_status: str, user) -> StockTransfer:
    transfer = StockTransfer.objects.select_for_update().get(pk=transfer_id)
    if transfer.status != TransferStatus.REQUESTED:
        raise ValidationError("Only pending requested transfers can be rejected or cancelled.")
    transfer.status = new_status
    transfer.approved_by = user
    transfer.save(update_fields=["status", "approved_by"])
    return transfer
