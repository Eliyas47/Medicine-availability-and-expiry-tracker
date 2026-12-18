"""
Tests for Suppliers, Purchase Orders, and GRN stock receiving.
"""
from datetime import date, timedelta
from decimal import Decimal
import pytest
from rest_framework import status
from rest_framework.test import APIClient

from apps.accounts.models import User, PharmacyMembership, UserRole
from apps.pharmacies.models import Pharmacy, PharmacyMedicine
from apps.medicines.models import Medicine, Category
from apps.inventory.models import Batch, StockMovement, MovementType
from apps.procurement.models import Supplier, PurchaseOrder, POStatus


@pytest.fixture
def setup_data(db):
    pharmacy = Pharmacy.objects.create(
        name="Bole Pharmacy", license_number="LIC-PROC-1",
        address="Bole", city="Addis Ababa", region="Addis Ababa", phone="+251911000011",
    )
    admin = User.objects.create_user(
        email="padmin@proc.et", password="Pass1234!", full_name="Pharm Admin", role=UserRole.PHARMACY_ADMIN
    )
    PharmacyMembership.objects.create(user=admin, pharmacy=pharmacy, role=UserRole.PHARMACY_ADMIN)
    staff = User.objects.create_user(
        email="staff@proc.et", password="Pass1234!", full_name="Staff", role=UserRole.INVENTORY_STAFF
    )
    PharmacyMembership.objects.create(user=staff, pharmacy=pharmacy, role=UserRole.INVENTORY_STAFF)
    cat = Category.objects.create(name="Antibiotics-Proc")
    med = Medicine.objects.create(
        generic_name="Amoxicillin", strength="500mg", dosage_form="capsule", category=cat
    )
    supplier = Supplier.objects.create(
        name="EPSS", code="SUP-EPSS-T", phone="+251110000000", city="Addis Ababa"
    )
    return pharmacy, admin, staff, med, supplier


def auth_client(email, password):
    client = APIClient()
    res = client.post("/api/auth/login/", {"email": email, "password": password}, format="json")
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {res.data['access']}")
    return client


def test_po_lifecycle_and_grn_creates_batch_and_movement(setup_data):
    pharmacy, admin, staff, med, supplier = setup_data
    staff_client = auth_client("staff@proc.et", "Pass1234!")
    admin_client = auth_client("padmin@proc.et", "Pass1234!")

    # Staff creates draft PO
    res = staff_client.post("/api/procurement/purchase-orders/", {
        "supplier": str(supplier.pk),
        "notes": "Monthly order",
        "items": [{"medicine": str(med.pk), "quantity_ordered": 100, "unit_cost": "10.00"}],
    }, format="json")
    assert res.status_code == status.HTTP_201_CREATED
    po_id = res.data["id"]
    item_id = res.data["items"][0]["id"]
    assert res.data["status"] == POStatus.DRAFT

    # Submit
    res = staff_client.post(f"/api/procurement/purchase-orders/{po_id}/submit/")
    assert res.status_code == status.HTTP_200_OK
    assert res.data["status"] == POStatus.SUBMITTED

    # Staff cannot approve
    res = staff_client.post(f"/api/procurement/purchase-orders/{po_id}/approve/")
    assert res.status_code == status.HTTP_403_FORBIDDEN

    # Pharmacy admin approves
    res = admin_client.post(f"/api/procurement/purchase-orders/{po_id}/approve/")
    assert res.status_code == status.HTTP_200_OK
    assert res.data["status"] == POStatus.APPROVED

    # Receive partial 60 units
    expiry = (date.today() + timedelta(days=365)).isoformat()
    res = staff_client.post(f"/api/procurement/purchase-orders/{po_id}/receive/", {
        "items": [{
            "item_id": item_id,
            "quantity_received": 60,
            "batch_number": "PO-BATCH-01",
            "expiry_date": expiry,
        }]
    }, format="json")
    assert res.status_code == status.HTTP_200_OK
    assert res.data["purchase_order"]["status"] == POStatus.PARTIALLY_RECEIVED
    assert Batch.objects.filter(pharmacy=pharmacy, batch_number="PO-BATCH-01", quantity=60).exists()
    assert StockMovement.objects.filter(
        pharmacy=pharmacy, movement_type=MovementType.RECEIVED, quantity=60
    ).exists()

    # Receive remaining 40 units
    res = staff_client.post(f"/api/procurement/purchase-orders/{po_id}/receive/", {
        "items": [{
            "item_id": item_id,
            "quantity_received": 40,
            "batch_number": "PO-BATCH-02",
            "expiry_date": expiry,
        }]
    }, format="json")
    assert res.status_code == status.HTTP_200_OK
    assert res.data["purchase_order"]["status"] == POStatus.RECEIVED


def test_suggest_reorder_returns_low_stock(setup_data):
    pharmacy, admin, staff, med, supplier = setup_data
    PharmacyMedicine.objects.create(pharmacy=pharmacy, medicine=med, minimum_stock_threshold=50)
    client = auth_client("padmin@proc.et", "Pass1234!")
    res = client.get("/api/procurement/purchase-orders/suggest-reorder/")
    assert res.status_code == status.HTTP_200_OK
    assert res.data["count"] == 1
    assert res.data["results"][0]["medicine_id"] == str(med.pk)
