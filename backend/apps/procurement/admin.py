from django.contrib import admin
from .models import Supplier, PurchaseOrder, PurchaseOrderItem


class PurchaseOrderItemInline(admin.TabularInline):
    model = PurchaseOrderItem
    extra = 0


@admin.register(Supplier)
class SupplierAdmin(admin.ModelAdmin):
    list_display = ["code", "name", "city", "phone", "payment_terms", "rating", "is_active"]
    list_filter = ["is_active", "city"]
    search_fields = ["name", "code", "contact_person"]


@admin.register(PurchaseOrder)
class PurchaseOrderAdmin(admin.ModelAdmin):
    list_display = ["po_number", "pharmacy", "supplier", "status", "order_date", "expected_delivery_date"]
    list_filter = ["status", "order_date"]
    search_fields = ["po_number", "supplier__name", "pharmacy__name"]
    inlines = [PurchaseOrderItemInline]
