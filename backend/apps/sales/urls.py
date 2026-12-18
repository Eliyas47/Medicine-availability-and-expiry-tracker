from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import CustomerViewSet, SaleInvoiceViewSet

router = DefaultRouter()
router.register("customers", CustomerViewSet, basename="customer")
router.register("invoices", SaleInvoiceViewSet, basename="sale-invoice")

urlpatterns = [
    path("", include(router.urls)),
]
