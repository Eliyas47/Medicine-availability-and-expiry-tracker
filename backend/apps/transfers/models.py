"""
Inter-pharmacy stock transfer models.
"""
import uuid
from django.db import models
from django.utils import timezone


class TransferStatus(models.TextChoices):
    REQUESTED = "requested", "Requested"
    IN_TRANSIT = "in_transit", "In Transit"
    COMPLETED = "completed", "Completed"
    REJECTED = "rejected", "Rejected"
    CANCELLED = "cancelled", "Cancelled"


def generate_transfer_number() -> str:
    today_str = timezone.localdate().strftime("%Y%m%d")
    suffix = uuid.uuid4().hex[:4].upper()
    return f"TRF-{today_str}-{suffix}"


class StockTransfer(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    transfer_number = models.CharField(max_length=50, unique=True, default=generate_transfer_number)
    from_pharmacy = models.ForeignKey(
        "pharmacies.Pharmacy",
        on_delete=models.CASCADE,
        related_name="outgoing_transfers",
    )
    to_pharmacy = models.ForeignKey(
        "pharmacies.Pharmacy",
        on_delete=models.CASCADE,
        related_name="incoming_transfers",
    )
    status = models.CharField(
        max_length=20,
        choices=TransferStatus.choices,
        default=TransferStatus.REQUESTED,
    )
    notes = models.TextField(blank=True, default="")
    requested_by = models.ForeignKey(
        "accounts.User",
        on_delete=models.SET_NULL,
        null=True,
        related_name="requested_transfers",
    )
    approved_by = models.ForeignKey(
        "accounts.User",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="approved_transfers",
    )
    completed_by = models.ForeignKey(
        "accounts.User",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="completed_transfers",
    )
    requested_at = models.DateTimeField(auto_now_add=True)
    dispatched_at = models.DateTimeField(null=True, blank=True)
    completed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "transfers_stocktransfer"
        ordering = ["-requested_at"]
        indexes = [
            models.Index(fields=["from_pharmacy", "status"]),
            models.Index(fields=["to_pharmacy", "status"]),
        ]

    def __str__(self):
        return f"{self.transfer_number}: {self.from_pharmacy.name} -> {self.to_pharmacy.name}"


class StockTransferItem(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    transfer = models.ForeignKey(
        StockTransfer,
        on_delete=models.CASCADE,
        related_name="items",
    )
    medicine = models.ForeignKey(
        "medicines.Medicine",
        on_delete=models.PROTECT,
        related_name="transfer_items",
    )
    source_batch = models.ForeignKey(
        "inventory.Batch",
        on_delete=models.PROTECT,
        related_name="outgoing_transfer_items",
    )
    destination_batch = models.ForeignKey(
        "inventory.Batch",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="incoming_transfer_items",
    )
    quantity = models.PositiveIntegerField()

    class Meta:
        db_table = "transfers_stocktransferitem"

    def __str__(self):
        return f"{self.medicine.generic_name} x {self.quantity}"
