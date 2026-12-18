from django.contrib import admin
from .models import Batch, StockMovement, SystemConfig


@admin.register(Batch)
class BatchAdmin(admin.ModelAdmin):
    list_display = ["batch_number", "medicine", "pharmacy", "quantity", "expiry_date", "status"]
    list_filter = ["status", "pharmacy"]
    search_fields = ["batch_number", "medicine__generic_name", "supplier"]


@admin.register(StockMovement)
class StockMovementAdmin(admin.ModelAdmin):
    list_display = ["movement_type", "medicine", "pharmacy", "quantity", "is_approved", "created_at"]
    list_filter = ["movement_type", "is_approved", "pharmacy"]
    search_fields = ["medicine__generic_name", "reference_number"]


@admin.register(SystemConfig)
class SystemConfigAdmin(admin.ModelAdmin):
    list_display = ["expiry_warning_days", "stale_stock_days", "low_stock_default_threshold", "updated_at"]
