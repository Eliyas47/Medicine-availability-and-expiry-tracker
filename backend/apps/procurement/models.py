"""
Procurement models: Supplier, PurchaseOrder, PurchaseOrderItem.
"""
import uuid
from decimal import Decimal
from django.db import models
from django.utils import timezone


class POStatus(models.TextChoices):
    DRAFT = "draft", "Draft"
    SUBMITTED = "submitted", "Submitted"
    APPROVED = "approved", "Approved"
    PARTIALLY_RECEIVED = "partially_received", "Partially Received"
    RECEIVED = "received", "Received"
    CANCELLED = "cancelled", "Cancelled"


class Supplier(models.Model):
    """Medicine supplier / wholesaler directory."""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    pharmacy = models.ForeignKey(
        "pharmacies.Pharmacy",
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="suppliers",
        help_text="Null for network-wide suppliers; set for pharmacy-specific suppliers.",
    )
    name = models.CharField(max_length=200)
    code = models.CharField(max_length=50, unique=True)
    contact_person = models.CharField(max_length=150, blank=True, default="")
    phone = models.CharField(max_length=30)
    email = models.EmailField(max_length=254, blank=True, default="")
    address = models.TextField(blank=True, default="")
    city = models.CharField(max_length=100, blank=True, default="")
    tax_id = models.CharField(max_length=80, blank=True, default="")
    payment_terms = models.CharField(max_length=100, blank=True, default="Net 30")
    lead_time_days = models.PositiveIntegerField(default=3)
    rating = models.DecimalField(max_digits=3, decimal_places=2, default=Decimal("5.00"))
    notes = models.TextField(blank=True, default="")
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "procurement_supplier"
        ordering = ["name"]
        indexes = [
            models.Index(fields=["is_active"]),
            models.Index(fields=["pharmacy"]),
        ]

    def __str__(self):
        return f"{self.name} ({self.code})"


def generate_po_number() -> str:
    today_str = timezone.localdate().strftime("%Y%m%d")
    suffix = uuid.uuid4().hex[:4].upper()
    return f"PO-{today_str}-{suffix}"


class PurchaseOrder(models.Model):
    """Purchase order placed to a supplier for a pharmacy."""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    po_number = models.CharField(max_length=50, unique=True, default=generate_po_number)
    pharmacy = models.ForeignKey(
        "pharmacies.Pharmacy",
        on_delete=models.CASCADE,
        related_name="purchase_orders",
    )
    supplier = models.ForeignKey(
        Supplier,
        on_delete=models.PROTECT,
        related_name="purchase_orders",
    )
    status = models.CharField(
        max_length=30,
        choices=POStatus.choices,
        default=POStatus.DRAFT,
    )
    order_date = models.DateField(default=timezone.localdate)
    expected_delivery_date = models.DateField(null=True, blank=True)
    received_date = models.DateField(null=True, blank=True)
    tax_amount = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("0.00"))
    discount_amount = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("0.00"))
    notes = models.TextField(blank=True, default="")
    created_by = models.ForeignKey(
        "accounts.User",
        on_delete=models.SET_NULL,
        null=True,
        related_name="created_purchase_orders",
    )
    approved_by = models.ForeignKey(
        "accounts.User",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="approved_purchase_orders",
    )
    approved_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "procurement_purchaseorder"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["pharmacy", "status"]),
            models.Index(fields=["supplier"]),
            models.Index(fields=["order_date"]),
        ]

    def __str__(self):
        return f"{self.po_number} — {self.supplier.name}"

    @property
    def subtotal(self) -> Decimal:
        return sum(
            (item.quantity_ordered * item.unit_cost for item in self.items.all()),
            Decimal("0.00"),
        )

    @property
    def total_amount(self) -> Decimal:
        return max(Decimal("0.00"), self.subtotal + self.tax_amount - self.discount_amount)


class PurchaseOrderItem(models.Model):
    """Line item inside a PurchaseOrder."""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    purchase_order = models.ForeignKey(
        PurchaseOrder,
        on_delete=models.CASCADE,
        related_name="items",
    )
    medicine = models.ForeignKey(
        "medicines.Medicine",
        on_delete=models.PROTECT,
        related_name="purchase_order_items",
    )
    quantity_ordered = models.PositiveIntegerField()
    quantity_received = models.PositiveIntegerField(default=0)
    unit_cost = models.DecimalField(max_digits=10, decimal_places=2)
    notes = models.CharField(max_length=255, blank=True, default="")

    class Meta:
        db_table = "procurement_purchaseorderitem"
        unique_together = [("purchase_order", "medicine")]

    def __str__(self):
        return f"{self.medicine.generic_name} x {self.quantity_ordered}"

    @property
    def line_total(self) -> Decimal:
        return self.quantity_ordered * self.unit_cost
