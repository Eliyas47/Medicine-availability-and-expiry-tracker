"""
Tests for finance expenses and P&L summary endpoints.
"""
from datetime import date, timedelta
from decimal import Decimal
import pytest
from rest_framework import status
from rest_framework.test import APIClient

from apps.accounts.models import User, PharmacyMembership, UserRole
from apps.pharmacies.models import Pharmacy
from apps.medicines.models import Medicine, Category
from apps.inventory.models import Batch, BatchStatus
from apps.sales.services import create_sale_invoice


@pytest.fixture
def finance_setup(db):
    pharmacy = Pharmacy.objects.create(
        name="Fin Pharmacy", license_number="LIC-FIN-1",
        address="Bole", city="Addis Ababa", region="Addis Ababa", phone="+251911000044",
    )
    admin = User.objects.create_user(
        email="fin@test.et", password="Pass1234!", full_name="Fin Admin", role=UserRole.PHARMACY_ADMIN
    )
    PharmacyMembership.objects.create(user=admin, pharmacy=pharmacy, role=UserRole.PHARMACY_ADMIN)
    cat = Category.objects.create(name="FinCat")
    med = Medicine.objects.create(generic_name="Omeprazole", strength="20mg", dosage_form="capsule", category=cat)
    batch = Batch.objects.create(
        pharmacy=pharmacy, medicine=med, batch_number="OMP-FIN-1",
        quantity=100, received_date=date.today(),
        expiry_date=date.today() + timedelta(days=180),
        unit_cost=Decimal("5.00"), status=BatchStatus.ACTIVE,
    )
    create_sale_invoice(
        pharmacy=pharmacy,
        user=admin,
        items_payload=[{"medicine": med, "batch": batch, "quantity": 10, "unit_price": Decimal("12.00")}],
    )
    return pharmacy, admin


def test_expense_and_pnl_summary(finance_setup):
    pharmacy, admin = finance_setup
    client = APIClient()
    login = client.post("/api/auth/login/", {"email": "fin@test.et", "password": "Pass1234!"}, format="json")
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {login.data['access']}")

    exp_res = client.post("/api/finance/expenses/", {
        "category": "utilities",
        "title": "Internet Bill",
        "amount": "20.00",
        "expense_date": str(date.today()),
    }, format="json")
    assert exp_res.status_code == status.HTTP_201_CREATED

    summary = client.get("/api/finance/summary/?days=30")
    assert summary.status_code == status.HTTP_200_OK
    # Revenue = 10 * 12 = 120; COGS = 10 * 5 = 50; Gross profit = 70; Expense = 20; Net profit = 50
    assert Decimal(summary.data["gross_revenue"]) == Decimal("120.00")
    assert Decimal(summary.data["cogs"]) == Decimal("50.00")
    assert Decimal(summary.data["gross_profit"]) == Decimal("70.00")
    assert Decimal(summary.data["operating_expenses"]) == Decimal("20.00")
    assert Decimal(summary.data["net_profit"]) == Decimal("50.00")
