from django.contrib import admin
from .models import StockTransfer, StockTransferItem


class StockTransferItemInline(admin.TabularInline):
    model = StockTransferItem
    extra = 0


@admin.register(StockTransfer)
class StockTransferAdmin(admin.ModelAdmin):
    list_display = ["transfer_number", "from_pharmacy", "to_pharmacy", "status", "requested_at"]
    list_filter = ["status", "requested_at"]
    search_fields = ["transfer_number", "from_pharmacy__name", "to_pharmacy__name"]
    inlines = [StockTransferItemInline]
