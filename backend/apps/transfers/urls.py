from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import StockTransferViewSet

router = DefaultRouter()
router.register("", StockTransferViewSet, basename="stock-transfer")

urlpatterns = [
    path("", include(router.urls)),
]
