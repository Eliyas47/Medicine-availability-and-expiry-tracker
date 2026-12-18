from django.contrib import admin
from .models import Expense


@admin.register(Expense)
class ExpenseAdmin(admin.ModelAdmin):
    list_display = ["title", "pharmacy", "category", "amount", "expense_date", "is_approved"]
    list_filter = ["category", "is_approved", "expense_date"]
    search_fields = ["title", "vendor_name", "reference_number"]
