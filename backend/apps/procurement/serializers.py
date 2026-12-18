"""
Serializers for procurement (suppliers and purchase orders).
"""
from decimal import Decimal
from django.db import transaction
from rest_framework import serializers
from .models import Supplier, PurchaseOrder, PurchaseOrderItem, POStatus


class SupplierSerializer(serializers.ModelSerializer):
    pharmacy_name = serializers.CharField(source="pharmacy.name", read_only=True, default="Network-Wide")

    class Meta:
        model = Supplier
        fields = [
            "id", "pharmacy", "pharmacy_name", "name", "code",
            "contact_person", "phone", "email", "address", "city",
            "tax_id", "payment_terms", "lead_time_days", "rating",
            "notes", "is_active", "created_at", "updated_at",
        ]
        read_only_fields = ["id", "pharmacy_name", "created_at", "updated_at"]

    def validate_code(self, value):
        qs = Supplier.objects.filter(code__iexact=value)
        if self.instance:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError("A supplier with this code already exists.")
        return value.upper()


class PurchaseOrderItemSerializer(serializers.ModelSerializer):
    medicine_name = serializers.CharField(source="medicine.generic_name", read_only=True)
    medicine_strength = serializers.CharField(source="medicine.strength", read_only=True)
    medicine_dosage_form = serializers.CharField(source="medicine.dosage_form", read_only=True)
    line_total = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)

    class Meta:
        model = PurchaseOrderItem
        fields = [
            "id", "medicine", "medicine_name", "medicine_strength",
            "medicine_dosage_form", "quantity_ordered", "quantity_received",
            "unit_cost", "line_total", "notes",
        ]
        read_only_fields = ["id", "quantity_received", "line_total"]


class PurchaseOrderSerializer(serializers.ModelSerializer):
    pharmacy_name = serializers.CharField(source="pharmacy.name", read_only=True)
    supplier_name = serializers.CharField(source="supplier.name", read_only=True)
    supplier_code = serializers.CharField(source="supplier.code", read_only=True)
    created_by_name = serializers.CharField(source="created_by.full_name", read_only=True, default=None)
    approved_by_name = serializers.CharField(source="approved_by.full_name", read_only=True, default=None)
    items = PurchaseOrderItemSerializer(many=True)
    subtotal = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)
    total_amount = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)

    class Meta:
        model = PurchaseOrder
        fields = [
            "id", "po_number", "pharmacy", "pharmacy_name",
            "supplier", "supplier_name", "supplier_code",
            "status", "order_date", "expected_delivery_date", "received_date",
            "tax_amount", "discount_amount", "subtotal", "total_amount",
            "notes", "items",
            "created_by", "created_by_name",
            "approved_by", "approved_by_name", "approved_at",
            "created_at", "updated_at",
        ]
        read_only_fields = [
            "id", "po_number", "pharmacy", "pharmacy_name",
            "status", "received_date", "subtotal", "total_amount",
            "created_by", "created_by_name",
            "approved_by", "approved_by_name", "approved_at",
            "created_at", "updated_at",
        ]

    def validate_items(self, value):
        if not value:
            raise serializers.ValidationError("Purchase order must contain at least one item.")
        seen = set()
        for item in value:
            med_id = str(item["medicine"].pk)
            if med_id in seen:
                raise serializers.ValidationError("Duplicate medicines in the same purchase order are not allowed.")
            seen.add(med_id)
            if item["quantity_ordered"] <= 0:
                raise serializers.ValidationError("Quantity ordered must be positive.")
            if item["unit_cost"] < Decimal("0"):
                raise serializers.ValidationError("Unit cost cannot be negative.")
        return value

    @transaction.atomic
    def create(self, validated_data):
        items_data = validated_data.pop("items")
        po = PurchaseOrder.objects.create(**validated_data)
        for item_data in items_data:
            PurchaseOrderItem.objects.create(purchase_order=po, **item_data)
        return po

    @transaction.atomic
    def update(self, instance, validated_data):
        if instance.status != POStatus.DRAFT:
            raise serializers.ValidationError("Only draft purchase orders can be edited.")
        items_data = validated_data.pop("items", None)
        for attr, val in validated_data.items():
            setattr(instance, attr, val)
        instance.save()
        if items_data is not None:
            instance.items.all().delete()
            for item_data in items_data:
                PurchaseOrderItem.objects.create(purchase_order=instance, **item_data)
        return instance


class ReceiveItemSerializer(serializers.Serializer):
    item_id = serializers.UUIDField()
    quantity_received = serializers.IntegerField(min_value=1)
    batch_number = serializers.CharField(max_length=100)
    expiry_date = serializers.DateField()
    unit_cost = serializers.DecimalField(max_digits=10, decimal_places=2, required=False)
    notes = serializers.CharField(max_length=500, required=False, allow_blank=True)


class POReceiveSerializer(serializers.Serializer):
    items = ReceiveItemSerializer(many=True)
