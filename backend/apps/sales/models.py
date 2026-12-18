"""
Sales & POS models: Customer, SaleInvoice, SaleInvoiceItem.
"""
import uuid
from decimal import Decimal
from django.db import models
from django.utils import timezone


class SaleType(models.TextChoices):
    RETAIL = "retail_sale", "Retail Sale"
    DISPENSE = "prescription_dispense", "Prescription Dispense"
    WHOLESALE = "wholesale", "Wholesale"


class PaymentMethod(models.TextChoices):
    CASH = "cash", "Cash"
    TELEBIRR = "telebirr", "Telebirr"
    CBE_BIRR = "cbe_birr", "CBE Birr"
    CARD = "card", "Card / POS"
    BANK_TRANSFER = "bank_transfer", "Bank Transfer"
    CREDIT = "credit", "Credit"


class PaymentStatus(models.TextChoices):
    PAID = "paid", "Paid"
    PENDING = "pending", "Pending"
    REFUNDED = "refunded", "Refunded"


class Customer(models.Model):
    """Patient / customer directory per pharmacy."""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    pharmacy = models.ForeignKey(
        "pharmacies.Pharmacy",
        on_delete=models.CASCADE,
        related_name="customers",
    )
    full_name = models.CharField(max_length=200)
    phone = models.CharField(max_length=30)
    email = models.EmailField(max_length=254, blank=True, default="")
    address = models.TextField(blank=True, default="")
    date_of_birth = models.DateField(null=True, blank=True)
    allergies = models.TextField(blank=True, default="")
    notes = models.TextField(blank=True, default="")
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "sales_customer"
        ordering = ["full_name"]
        indexes = [
            models.Index(fields=["pharmacy", "is_active"]),
            models.Index(fields=["phone"]),
        ]

    def __str__(self):
        return f"{self.full_name} ({self.phone})"


def generate_invoice_number() -> str:
    today_str = timezone.localdate().strftime("%Y%m%d")
    suffix = uuid.uuid4().hex[:5].upper()
    return f"INV-{today_str}-{suffix}"


class SaleInvoice(models.Model):
    """POS / Dispensing invoice header."""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    invoice_number = models.CharField(max_length=50, unique=True, default=generate_invoice_number)
    pharmacy = models.ForeignKey(
        "pharmacies.Pharmacy",
        on_delete=models.CASCADE,
        related_name="sale_invoices",
    )
    customer = models.ForeignKey(
        Customer,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="invoices",
    )
    customer_name = models.CharField(max_length=200, default="Walk-in Customer")
    sale_type = models.CharField(max_length=30, choices=SaleType.choices, default=SaleType.RETAIL)
    prescription_number = models.CharField(max_length=100, blank=True, default="")
    payment_method = models.CharField(max_length=30, choices=PaymentMethod.choices, default=PaymentMethod.CASH)
    payment_status = models.CharField(max_length=20, choices=PaymentStatus.choices, default=PaymentStatus.PAID)
    subtotal = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("0.00"))
    discount_amount = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("0.00"))
    tax_amount = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("0.00"))
    total_amount = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("0.00"))
    notes = models.TextField(blank=True, default="")
    created_by = models.ForeignKey(
        "accounts.User",
        on_delete=models.SET_NULL,
        null=True,
        related_name="sale_invoices",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "sales_invoice"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["pharmacy", "created_at"]),
            models.Index(fields=["payment_status"]),
            models.Index(fields=["payment_method"]),
        ]

    def __str__(self):
        return f"{self.invoice_number} — {self.total_amount} ETB"


class SaleInvoiceItem(models.Model):
    """Line item linked to the exact batch deducted."""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    invoice = models.ForeignKey(
        SaleInvoice,
        on_delete=models.CASCADE,
        related_name="items",
    )
    medicine = models.ForeignKey(
        "medicines.Medicine",
        on_delete=models.PROTECT,
        related_name="sale_items",
    )
    batch = models.ForeignKey(
        "inventory.Batch",
        on_delete=models.PROTECT,
        related_name="sale_items",
    )
    quantity = models.PositiveIntegerField()
    unit_price = models.DecimalField(max_digits=10, decimal_places=2)
    line_total = models.DecimalField(max_digits=12, decimal_places=2)

    class Meta:
        db_table = "sales_invoiceitem"

    def __str__(self):
        return f"{self.medicine.generic_name} x {self.quantity} ({self.batch.batch_number})"
