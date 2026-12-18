from django.contrib import admin
from .models import Customer, SaleInvoice, SaleInvoiceItem


class SaleInvoiceItemInline(admin.TabularInline):
    model = SaleInvoiceItem
    extra = 0


@admin.register(Customer)
class CustomerAdmin(admin.ModelAdmin):
    list_display = ["full_name", "phone", "pharmacy", "is_active"]
    list_filter = ["is_active", "pharmacy"]
    search_fields = ["full_name", "phone"]


@admin.register(SaleInvoice)
class SaleInvoiceAdmin(admin.ModelAdmin):
    list_display = ["invoice_number", "pharmacy", "customer_name", "sale_type", "payment_method", "payment_status", "total_amount", "created_at"]
    list_filter = ["sale_type", "payment_method", "payment_status"]
    search_fields = ["invoice_number", "customer_name"]
    inlines = [SaleInvoiceItemInline]
