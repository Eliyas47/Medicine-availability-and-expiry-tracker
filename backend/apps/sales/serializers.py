"""
Serializers for customers and POS sale invoices.
"""
from decimal import Decimal
from rest_framework import serializers
from apps.medicines.models import Medicine
from apps.inventory.models import Batch
from .models import Customer, SaleInvoice, SaleInvoiceItem


class CustomerSerializer(serializers.ModelSerializer):
    pharmacy_name = serializers.CharField(source="pharmacy.name", read_only=True)

    class Meta:
        model = Customer
        fields = [
            "id", "pharmacy", "pharmacy_name", "full_name", "phone",
            "email", "address", "date_of_birth", "allergies", "notes",
            "is_active", "created_at", "updated_at",
        ]
        read_only_fields = ["id", "pharmacy", "pharmacy_name", "created_at", "updated_at"]


class SaleInvoiceItemReadSerializer(serializers.ModelSerializer):
    medicine_name = serializers.CharField(source="medicine.generic_name", read_only=True)
    medicine_strength = serializers.CharField(source="medicine.strength", read_only=True)
    batch_number = serializers.CharField(source="batch.batch_number", read_only=True)

    class Meta:
        model = SaleInvoiceItem
        fields = [
            "id", "medicine", "medicine_name", "medicine_strength",
            "batch", "batch_number", "quantity", "unit_price", "line_total",
        ]


class SaleInvoiceItemWriteSerializer(serializers.Serializer):
    medicine = serializers.PrimaryKeyRelatedField(queryset=Medicine.objects.filter(is_active=True))
    batch = serializers.PrimaryKeyRelatedField(queryset=Batch.objects.all(), required=False, allow_null=True)
    quantity = serializers.IntegerField(min_value=1)
    unit_price = serializers.DecimalField(max_digits=10, decimal_places=2, min_value=Decimal("0.00"))


class SaleInvoiceSerializer(serializers.ModelSerializer):
    pharmacy_name = serializers.CharField(source="pharmacy.name", read_only=True)
    created_by_name = serializers.CharField(source="created_by.full_name", read_only=True, default=None)
    items = SaleInvoiceItemReadSerializer(many=True, read_only=True)

    class Meta:
        model = SaleInvoice
        fields = [
            "id", "invoice_number", "pharmacy", "pharmacy_name",
            "customer", "customer_name", "sale_type", "prescription_number",
            "payment_method", "payment_status",
            "subtotal", "discount_amount", "tax_amount", "total_amount",
            "notes", "items", "created_by", "created_by_name",
            "created_at", "updated_at",
        ]


class SaleInvoiceCreateSerializer(serializers.Serializer):
    pharmacy = serializers.UUIDField(required=False)
    customer = serializers.PrimaryKeyRelatedField(
        queryset=Customer.objects.filter(is_active=True), required=False, allow_null=True
    )
    customer_name = serializers.CharField(max_length=200, required=False, allow_blank=True, default="Walk-in Customer")
    sale_type = serializers.ChoiceField(choices=["retail_sale", "prescription_dispense", "wholesale"], default="retail_sale")
    prescription_number = serializers.CharField(max_length=100, required=False, allow_blank=True, default="")
    payment_method = serializers.ChoiceField(
        choices=["cash", "telebirr", "cbe_birr", "card", "bank_transfer", "credit"],
        default="cash",
    )
    payment_status = serializers.ChoiceField(choices=["paid", "pending"], default="paid")
    discount_amount = serializers.DecimalField(max_digits=12, decimal_places=2, min_value=Decimal("0.00"), default=Decimal("0.00"))
    tax_amount = serializers.DecimalField(max_digits=12, decimal_places=2, min_value=Decimal("0.00"), default=Decimal("0.00"))
    notes = serializers.CharField(required=False, allow_blank=True, default="")
    items = SaleInvoiceItemWriteSerializer(many=True)
