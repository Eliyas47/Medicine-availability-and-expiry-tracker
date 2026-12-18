from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import ExpenseViewSet, FinanceSummaryView

router = DefaultRouter()
router.register("expenses", ExpenseViewSet, basename="expense")

urlpatterns = [
    path("summary/", FinanceSummaryView.as_view(), name="finance-summary"),
    path("", include(router.urls)),
]
