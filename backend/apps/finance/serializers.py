from decimal import Decimal
from rest_framework import serializers
from .models import Expense


class ExpenseSerializer(serializers.ModelSerializer):
    pharmacy_name = serializers.CharField(source="pharmacy.name", read_only=True)
    category_display = serializers.CharField(source="get_category_display", read_only=True)
    recorded_by_name = serializers.CharField(source="recorded_by.full_name", read_only=True, default=None)

    class Meta:
        model = Expense
        fields = [
            "id", "pharmacy", "pharmacy_name", "category", "category_display",
            "title", "amount", "expense_date", "reference_number", "vendor_name",
            "notes", "recorded_by", "recorded_by_name", "is_approved",
            "created_at", "updated_at",
        ]
        read_only_fields = [
            "id", "pharmacy", "pharmacy_name", "category_display",
            "recorded_by", "recorded_by_name", "created_at", "updated_at",
        ]

    def validate_amount(self, value: Decimal) -> Decimal:
        if value <= Decimal("0"):
            raise serializers.ValidationError("Expense amount must be greater than zero.")
        return value
