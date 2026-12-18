"""
Tests for POS SaleInvoice creation, FEFO batch allocation, and refunds.
"""
from datetime import date, timedelta
from decimal import Decimal
import pytest
from rest_framework import status
from rest_framework.test import APIClient

from apps.accounts.models import User, PharmacyMembership, UserRole
from apps.pharmacies.models import Pharmacy
from apps.medicines.models import Medicine, Category
from apps.inventory.models import Batch, BatchStatus, StockMovement, MovementType
from apps.sales.models import PaymentStatus


@pytest.fixture
def pos_setup(db):
    pharmacy = Pharmacy.objects.create(
        name="POS Pharmacy", license_number="LIC-POS-1",
        address="Bole", city="Addis Ababa", region="Addis Ababa", phone="+251911000022",
    )
    admin = User.objects.create_user(
        email="padmin@pos.et", password="Pass1234!", full_name="POS Admin", role=UserRole.PHARMACY_ADMIN
    )
    PharmacyMembership.objects.create(user=admin, pharmacy=pharmacy, role=UserRole.PHARMACY_ADMIN)
    cat = Category.objects.create(name="Analgesics-POS")
    med = Medicine.objects.create(
        generic_name="Paracetamol", strength="500mg", dosage_form="tablet", category=cat
    )
    # Earlier batch (expires in 30 days)
    b1 = Batch.objects.create(
        pharmacy=pharmacy, medicine=med, batch_number="PCM-EARLY",
        quantity=10, received_date=date.today(),
        expiry_date=date.today() + timedelta(days=30),
        unit_cost=Decimal("2.00"), status=BatchStatus.EXPIRING_SOON,
    )
    # Later batch (expires in 300 days)
    b2 = Batch.objects.create(
        pharmacy=pharmacy, medicine=med, batch_number="PCM-LATE",
        quantity=50, received_date=date.today(),
        expiry_date=date.today() + timedelta(days=300),
        unit_cost=Decimal("2.00"), status=BatchStatus.ACTIVE,
    )
    return pharmacy, admin, med, b1, b2


def test_fefo_sale_splits_across_batches_and_refund_restores(pos_setup):
    pharmacy, admin, med, b1, b2 = pos_setup
    client = APIClient()
    login = client.post("/api/auth/login/", {"email": "padmin@pos.et", "password": "Pass1234!"}, format="json")
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {login.data['access']}")

    # Sell 15 units without specifying batch -> should take 10 from PCM-EARLY and 5 from PCM-LATE
    res = client.post("/api/sales/invoices/", {
        "customer_name": "Abebe",
        "sale_type": "retail_sale",
        "payment_method": "telebirr",
        "items": [{"medicine": str(med.pk), "quantity": 15, "unit_price": "5.00"}],
    }, format="json")
    assert res.status_code == status.HTTP_201_CREATED
    assert Decimal(res.data["total_amount"]) == Decimal("75.00")
    assert len(res.data["items"]) == 2

    b1.refresh_from_db()
    b2.refresh_from_db()
    assert b1.quantity == 0
    assert b1.status == BatchStatus.DEPLETED
    assert b2.quantity == 45

    # Refund invoice
    inv_id = res.data["id"]
    refund_res = client.post(f"/api/sales/invoices/{inv_id}/refund/")
    assert refund_res.status_code == status.HTTP_200_OK
    assert refund_res.data["payment_status"] == PaymentStatus.REFUNDED

    b1.refresh_from_db()
    b2.refresh_from_db()
    assert b1.quantity == 10
    assert b2.quantity == 50
    assert StockMovement.objects.filter(movement_type=MovementType.RETURNED).count() == 2


def test_sale_insufficient_stock_rejected(pos_setup):
    pharmacy, admin, med, b1, b2 = pos_setup
    client = APIClient()
    login = client.post("/api/auth/login/", {"email": "padmin@pos.et", "password": "Pass1234!"}, format="json")
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {login.data['access']}")

    res = client.post("/api/sales/invoices/", {
        "items": [{"medicine": str(med.pk), "quantity": 999, "unit_price": "5.00"}],
    }, format="json")
    assert res.status_code == status.HTTP_400_BAD_REQUEST
