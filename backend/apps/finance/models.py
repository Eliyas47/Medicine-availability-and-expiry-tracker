"""
Finance models: Expense tracking for pharmacy operations.
"""
import uuid
from django.db import models
from django.utils import timezone


class ExpenseCategory(models.TextChoices):
    RENT = "rent", "Rent & Facilities"
    UTILITIES = "utilities", "Utilities & Internet"
    SALARIES = "salaries", "Salaries & Benefits"
    SUPPLIES = "supplies", "Medical & Store Supplies"
    PROCUREMENT = "procurement", "Procurement & Shipping"
    MAINTENANCE = "maintenance", "Equipment Maintenance"
    EXPIRED_WRITEOFF = "expired_writeoff", "Expired Stock Write-Off"
    MARKETING = "marketing", "Marketing"
    OTHER = "other", "Other"


class Expense(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    pharmacy = models.ForeignKey(
        "pharmacies.Pharmacy",
        on_delete=models.CASCADE,
        related_name="expenses",
    )
    category = models.CharField(
        max_length=30,
        choices=ExpenseCategory.choices,
        default=ExpenseCategory.OTHER,
    )
    title = models.CharField(max_length=200)
    amount = models.DecimalField(max_digits=12, decimal_places=2)
    expense_date = models.DateField(default=timezone.localdate)
    reference_number = models.CharField(max_length=100, blank=True, default="")
    vendor_name = models.CharField(max_length=200, blank=True, default="")
    notes = models.TextField(blank=True, default="")
    recorded_by = models.ForeignKey(
        "accounts.User",
        on_delete=models.SET_NULL,
        null=True,
        related_name="recorded_expenses",
    )
    approved_by = models.ForeignKey(
        "accounts.User",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="approved_expenses",
    )
    is_approved = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "finance_expense"
        ordering = ["-expense_date", "-created_at"]
        indexes = [
            models.Index(fields=["pharmacy", "expense_date"]),
            models.Index(fields=["category"]),
        ]

    def __str__(self):
        return f"{self.title} — {self.amount} ETB"
