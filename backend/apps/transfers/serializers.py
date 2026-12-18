"""
Serializers for inter-pharmacy stock transfers.
"""
from django.db import transaction
from django.utils import timezone
from rest_framework import serializers
from apps.inventory.models import Batch
from .models import StockTransfer, StockTransferItem


class StockTransferItemReadSerializer(serializers.ModelSerializer):
    medicine_name = serializers.CharField(source="medicine.generic_name", read_only=True)
    medicine_strength = serializers.CharField(source="medicine.strength", read_only=True)
    source_batch_number = serializers.CharField(source="source_batch.batch_number", read_only=True)
    destination_batch_number = serializers.CharField(source="destination_batch.batch_number", read_only=True, default=None)
    expiry_date = serializers.DateField(source="source_batch.expiry_date", read_only=True)

    class Meta:
        model = StockTransferItem
        fields = [
            "id", "medicine", "medicine_name", "medicine_strength",
            "source_batch", "source_batch_number",
            "destination_batch", "destination_batch_number",
            "expiry_date", "quantity",
        ]


class StockTransferItemWriteSerializer(serializers.Serializer):
    source_batch = serializers.PrimaryKeyRelatedField(queryset=Batch.objects.select_related("medicine"))
    quantity = serializers.IntegerField(min_value=1)


class StockTransferSerializer(serializers.ModelSerializer):
    from_pharmacy_name = serializers.CharField(source="from_pharmacy.name", read_only=True)
    to_pharmacy_name = serializers.CharField(source="to_pharmacy.name", read_only=True)
    requested_by_name = serializers.CharField(source="requested_by.full_name", read_only=True, default=None)
    approved_by_name = serializers.CharField(source="approved_by.full_name", read_only=True, default=None)
    completed_by_name = serializers.CharField(source="completed_by.full_name", read_only=True, default=None)
    items = StockTransferItemReadSerializer(many=True, read_only=True)

    class Meta:
        model = StockTransfer
        fields = [
            "id", "transfer_number",
            "from_pharmacy", "from_pharmacy_name",
            "to_pharmacy", "to_pharmacy_name",
            "status", "notes", "items",
            "requested_by", "requested_by_name",
            "approved_by", "approved_by_name",
            "completed_by", "completed_by_name",
            "requested_at", "dispatched_at", "completed_at",
        ]


class StockTransferCreateSerializer(serializers.ModelSerializer):
    items = StockTransferItemWriteSerializer(many=True)

    class Meta:
        model = StockTransfer
        fields = ["from_pharmacy", "to_pharmacy", "notes", "items"]

    def validate(self, attrs):
        from_ph = attrs["from_pharmacy"]
        to_ph = attrs["to_pharmacy"]
        if from_ph == to_ph:
            raise serializers.ValidationError("Source and destination pharmacies must be different.")
        items = attrs.get("items") or []
        if not items:
            raise serializers.ValidationError({"items": "At least one item is required."})
        today = timezone.localdate()
        for entry in items:
            batch = entry["source_batch"]
            qty = entry["quantity"]
            if batch.pharmacy_id != from_ph.pk:
                raise serializers.ValidationError(
                    f"Batch {batch.batch_number} does not belong to {from_ph.name}."
                )
            if batch.expiry_date < today:
                raise serializers.ValidationError(f"Batch {batch.batch_number} is expired.")
            if batch.quantity < qty:
                raise serializers.ValidationError(
                    f"Batch {batch.batch_number} has only {batch.quantity} units available."
                )
        return attrs

    @transaction.atomic
    def create(self, validated_data):
        items_data = validated_data.pop("items")
        transfer = StockTransfer.objects.create(**validated_data)
        for entry in items_data:
            batch = entry["source_batch"]
            StockTransferItem.objects.create(
                transfer=transfer,
                medicine=batch.medicine,
                source_batch=batch,
                quantity=entry["quantity"],
            )
        return transfer
