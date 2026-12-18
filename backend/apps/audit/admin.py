from django.contrib import admin
from .models import AuditLog


@admin.register(AuditLog)
class AuditLogAdmin(admin.ModelAdmin):
    list_display = ["created_at", "user_email", "action", "model_name", "object_repr", "ip_address"]
    list_filter = ["action", "model_name"]
    search_fields = ["user_email", "object_repr", "object_id"]
    readonly_fields = [
        "user", "user_email", "action", "model_name",
        "object_id", "object_repr", "changes", "ip_address", "created_at",
    ]
