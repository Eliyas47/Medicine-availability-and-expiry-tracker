"""
Procurement business services (atomic GRN receiving into Batch + StockMovement).
"""
from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from apps.inventory.models import Batch, StockMovement, MovementType
from apps.inventory.services import compute_batch_status
from .models import PurchaseOrder, PurchaseOrderItem, POStatus


@transaction.atomic
def receive_purchase_order(po_id: str, received_items: list[dict], user) -> tuple[PurchaseOrder, list[Batch]]:
    """
    Receive items from an approved/submitted/partially_received purchase order.
    Each entry in `received_items`:
      {
        "item_id": UUID/str,
        "quantity_received": int,
        "batch_number": str,
        "expiry_date": date,
        "unit_cost": Decimal (optional, defaults to item.unit_cost),
        "notes": str (optional)
      }
    Creates Batch + StockMovement(RECEIVED) atomically and updates PO status.
    """
    po = PurchaseOrder.objects.select_for_update().select_related("pharmacy", "supplier").get(pk=po_id)

    if po.status in (POStatus.CANCELLED, POStatus.RECEIVED):
        raise ValidationError(f"Cannot receive items for a purchase order with status '{po.status}'.")
    if po.status == POStatus.DRAFT:
        raise ValidationError("Purchase order must be submitted or approved before receiving stock.")

    if not received_items:
        raise ValidationError("At least one received item must be provided.")

    today = timezone.localdate()
    created_batches = []

    for entry in received_items:
        item = PurchaseOrderItem.objects.select_for_update().select_related("medicine").get(
            pk=entry["item_id"], purchase_order=po
        )
        qty = int(entry["quantity_received"])
        if qty <= 0:
            raise ValidationError(f"Received quantity for {item.medicine.generic_name} must be positive.")

        remaining = item.quantity_ordered - item.quantity_received
        if qty > remaining:
            raise ValidationError(
                f"Cannot receive {qty} units of {item.medicine.generic_name}; only {remaining} remaining."
            )

        expiry_date = entry["expiry_date"]
        if expiry_date <= today:
            raise ValidationError(f"Expiry date for {item.medicine.generic_name} must be in the future.")

        batch_number = entry["batch_number"].strip()
        if Batch.objects.filter(pharmacy=po.pharmacy, batch_number=batch_number).exists():
            raise ValidationError(
                f"Batch number '{batch_number}' already exists in {po.pharmacy.name}."
            )

        unit_cost = entry.get("unit_cost") or item.unit_cost
        batch = Batch(
            pharmacy=po.pharmacy,
            medicine=item.medicine,
            batch_number=batch_number,
            quantity=qty,
            received_date=today,
            expiry_date=expiry_date,
            supplier=po.supplier.name,
            unit_cost=unit_cost,
            notes=entry.get("notes") or f"Received via {po.po_number}",
            created_by=user,
        )
        batch.status = compute_batch_status(batch, warning_days=po.pharmacy.expiry_warning_days)
        batch.save()
        created_batches.append(batch)

        StockMovement.objects.create(
            pharmacy=po.pharmacy,
            medicine=item.medicine,
            batch=batch,
            movement_type=MovementType.RECEIVED,
            quantity=qty,
            unit_price=unit_cost,
            reference_number=po.po_number,
            notes=f"GRN from {po.supplier.name}",
            performed_by=user,
            is_approved=True,
        )

        item.quantity_received += qty
        item.save(update_fields=["quantity_received"])

    # Determine new PO status
    all_items = list(po.items.all())
    if all(i.quantity_received >= i.quantity_ordered for i in all_items):
        po.status = POStatus.RECEIVED
        po.received_date = today
    else:
        po.status = POStatus.PARTIALLY_RECEIVED
    po.save(update_fields=["status", "received_date", "updated_at"])

    return po, created_batches
