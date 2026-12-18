"""
Sales & FEFO POS allocation services.
"""
from decimal import Decimal
from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from apps.inventory.models import Batch, MovementType
from apps.inventory.services import perform_movement
from .models import SaleInvoice, SaleInvoiceItem, SaleType, PaymentStatus


@transaction.atomic
def create_sale_invoice(
    pharmacy,
    user,
    items_payload: list[dict],
    customer=None,
    customer_name: str = "Walk-in Customer",
    sale_type: str = SaleType.RETAIL,
    prescription_number: str = "",
    payment_method: str = "cash",
    payment_status: str = PaymentStatus.PAID,
    discount_amount: Decimal = Decimal("0.00"),
    tax_amount: Decimal = Decimal("0.00"),
    notes: str = "",
) -> SaleInvoice:
    """
    Create a SaleInvoice and atomically deduct stock using explicit batch or FEFO.
    """
    if not items_payload:
        raise ValidationError({"items": "Invoice must include at least one item."})

    if customer and customer.pharmacy_id != pharmacy.pk:
        raise ValidationError({"customer": "Customer does not belong to this pharmacy."})

    resolved_customer_name = customer.full_name if customer else (customer_name or "Walk-in Customer")

    invoice = SaleInvoice.objects.create(
        pharmacy=pharmacy,
        customer=customer,
        customer_name=resolved_customer_name,
        sale_type=sale_type,
        prescription_number=prescription_number,
        payment_method=payment_method,
        payment_status=payment_status,
        discount_amount=discount_amount,
        tax_amount=tax_amount,
        notes=notes,
        created_by=user,
    )

    movement_type = (
        MovementType.DISPENSED if sale_type == SaleType.DISPENSE else MovementType.SOLD
    )
    today = timezone.localdate()
    subtotal = Decimal("0.00")

    for entry in items_payload:
        medicine = entry["medicine"]
        qty_needed = int(entry["quantity"])
        unit_price = Decimal(str(entry["unit_price"]))
        explicit_batch = entry.get("batch")

        if qty_needed <= 0:
            raise ValidationError("Item quantity must be positive.")
        if unit_price < Decimal("0"):
            raise ValidationError("Unit price cannot be negative.")

        if explicit_batch:
            if explicit_batch.pharmacy_id != pharmacy.pk:
                raise ValidationError(f"Batch {explicit_batch.batch_number} does not belong to {pharmacy.name}.")
            if explicit_batch.medicine_id != medicine.pk:
                raise ValidationError(f"Batch {explicit_batch.batch_number} does not match medicine {medicine.generic_name}.")
            allocations = [(explicit_batch, qty_needed)]
        else:
            # FEFO: earliest expiry date >= today with quantity > 0
            fefo_batches = list(
                Batch.objects.select_for_update()
                .filter(
                    pharmacy=pharmacy,
                    medicine=medicine,
                    expiry_date__gte=today,
                    quantity__gt=0,
                )
                .order_by("expiry_date", "created_at")
            )
            total_available = sum(b.quantity for b in fefo_batches)
            if total_available < qty_needed:
                raise ValidationError(
                    f"Insufficient usable stock for {medicine.generic_name}. "
                    f"Available: {total_available}, requested: {qty_needed}."
                )
            allocations = []
            remaining = qty_needed
            for b in fefo_batches:
                if remaining <= 0:
                    break
                take = min(b.quantity, remaining)
                allocations.append((b, take))
                remaining -= take

        for batch, take_qty in allocations:
            perform_movement(
                batch_id=str(batch.pk),
                quantity=-take_qty,
                movement_type=movement_type,
                user=user,
                unit_price=unit_price,
                reference_number=invoice.invoice_number,
                notes=f"{sale_type} — {resolved_customer_name}",
            )
            line_total = Decimal(take_qty) * unit_price
            SaleInvoiceItem.objects.create(
                invoice=invoice,
                medicine=medicine,
                batch=batch,
                quantity=take_qty,
                unit_price=unit_price,
                line_total=line_total,
            )
            subtotal += line_total

    invoice.subtotal = subtotal
    invoice.total_amount = max(Decimal("0.00"), subtotal - discount_amount + tax_amount)
    invoice.save(update_fields=["subtotal", "total_amount", "updated_at"])
    return invoice


@transaction.atomic
def refund_sale_invoice(invoice_id: str, user) -> SaleInvoice:
    """Refund a paid/pending invoice and restore stock to the original batches."""
    invoice = SaleInvoice.objects.select_for_update().prefetch_related("items__batch").get(pk=invoice_id)
    if invoice.payment_status == PaymentStatus.REFUNDED:
        raise ValidationError("This invoice has already been refunded.")

    today = timezone.localdate()
    for item in invoice.items.all():
        if item.batch.expiry_date >= today:
            perform_movement(
                batch_id=str(item.batch_id),
                quantity=item.quantity,
                movement_type=MovementType.RETURNED,
                user=user,
                unit_price=item.unit_price,
                reference_number=invoice.invoice_number,
                notes=f"Refund for {invoice.invoice_number}",
            )

    invoice.payment_status = PaymentStatus.REFUNDED
    invoice.save(update_fields=["payment_status", "updated_at"])
    return invoice
