"""
Tests for inter-pharmacy stock transfers.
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
from apps.transfers.models import TransferStatus


@pytest.fixture
def transfer_setup(db):
    ph_a = Pharmacy.objects.create(
        name="Source Pharmacy", license_number="LIC-TRF-A",
        address="Bole", city="Addis Ababa", region="Addis Ababa", phone="+251911000031",
    )
    ph_b = Pharmacy.objects.create(
        name="Dest Pharmacy", license_number="LIC-TRF-B",
        address="Piassa", city="Adama", region="Oromia", phone="+251911000032",
    )
    admin_a = User.objects.create_user(
        email="admina@trf.et", password="Pass1234!", full_name="Admin A", role=UserRole.PHARMACY_ADMIN
    )
    PharmacyMembership.objects.create(user=admin_a, pharmacy=ph_a, role=UserRole.PHARMACY_ADMIN)
    admin_b = User.objects.create_user(
        email="adminb@trf.et", password="Pass1234!", full_name="Admin B", role=UserRole.PHARMACY_ADMIN
    )
    PharmacyMembership.objects.create(user=admin_b, pharmacy=ph_b, role=UserRole.PHARMACY_ADMIN)
    cat = Category.objects.create(name="TRF-Cat")
    med = Medicine.objects.create(generic_name="Metformin", strength="500mg", dosage_form="tablet", category=cat)
    batch = Batch.objects.create(
        pharmacy=ph_a, medicine=med, batch_number="MET-SRC-1",
        quantity=100, received_date=date.today(),
        expiry_date=date.today() + timedelta(days=200),
        unit_cost=Decimal("4.00"), status=BatchStatus.ACTIVE,
    )
    return ph_a, ph_b, admin_a, admin_b, med, batch


def test_full_transfer_workflow(transfer_setup):
    ph_a, ph_b, admin_a, admin_b, med, src_batch = transfer_setup

    client_a = APIClient()
    l_a = client_a.post("/api/auth/login/", {"email": "admina@trf.et", "password": "Pass1234!"}, format="json")
    client_a.credentials(HTTP_AUTHORIZATION=f"Bearer {l_a.data['access']}")

    client_b = APIClient()
    l_b = client_b.post("/api/auth/login/", {"email": "adminb@trf.et", "password": "Pass1234!"}, format="json")
    client_b.credentials(HTTP_AUTHORIZATION=f"Bearer {l_b.data['access']}")

    # Request transfer
    res = client_b.post("/api/transfers/", {
        "from_pharmacy": str(ph_a.pk),
        "to_pharmacy": str(ph_b.pk),
        "notes": "Urgent transfer",
        "items": [{"source_batch": str(src_batch.pk), "quantity": 30}],
    }, format="json")
    assert res.status_code == status.HTTP_201_CREATED
    trf_id = res.data["id"]

    # Source dispatches
    disp = client_a.post(f"/api/transfers/{trf_id}/dispatch/")
    assert disp.status_code == status.HTTP_200_OK
    assert disp.data["status"] == TransferStatus.IN_TRANSIT
    src_batch.refresh_from_db()
    assert src_batch.quantity == 70
    assert StockMovement.objects.filter(pharmacy=ph_a, movement_type=MovementType.TRANSFER_OUT, quantity=-30).exists()

    # Destination completes
    comp = client_b.post(f"/api/transfers/{trf_id}/complete/")
    assert comp.status_code == status.HTTP_200_OK
    assert comp.data["status"] == TransferStatus.COMPLETED
    assert Batch.objects.filter(pharmacy=ph_b, medicine=med, quantity=30).exists()
    assert StockMovement.objects.filter(pharmacy=ph_b, movement_type=MovementType.TRANSFER_IN, quantity=30).exists()
