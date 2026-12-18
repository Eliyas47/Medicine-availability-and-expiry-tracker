"""
Tests for ERP System Admin Dashboard, Alerts Feed, Inventory Summary, and seed_erp command.
"""
from datetime import date, timedelta
from decimal import Decimal
import pytest
from django.core.management import call_command
from rest_framework import status
from rest_framework.test import APIClient

from apps.accounts.models import User, PharmacyMembership, UserRole
from apps.pharmacies.models import Pharmacy
from apps.medicines.models import Medicine, Category
from apps.inventory.models import Batch, BatchStatus


@pytest.fixture
def erp_admin_setup(db):
    sysadmin = User.objects.create_user(
        email="sys@erp.et", password="Pass1234!", full_name="Sys Admin", role=UserRole.SYSTEM_ADMIN
    )
    ph = Pharmacy.objects.create(
        name="ERP Pharmacy", license_number="LIC-ERP-1",
        address="Bole", city="Addis Ababa", region="Addis Ababa", phone="+251911000099",
    )
    padmin = User.objects.create_user(
        email="pa@erp.et", password="Pass1234!", full_name="Pharm Admin", role=UserRole.PHARMACY_ADMIN
    )
    PharmacyMembership.objects.create(user=padmin, pharmacy=ph, role=UserRole.PHARMACY_ADMIN)
    cat = Category.objects.create(name="ERP-Cat")
    med = Medicine.objects.create(generic_name="Amlodipine", strength="5mg", dosage_form="tablet", category=cat)
    Batch.objects.create(
        pharmacy=ph, medicine=med, batch_number="AML-01",
        quantity=50, received_date=date.today(),
        expiry_date=date.today() + timedelta(days=120),
        unit_cost=Decimal("6.00"), status=BatchStatus.ACTIVE,
    )
    return sysadmin, padmin, ph, med


def test_system_dashboard_and_user_pharmacy_assignment(erp_admin_setup):
    sysadmin, padmin, ph, med = erp_admin_setup
    client = APIClient()
    login = client.post("/api/auth/login/", {"email": "sys@erp.et", "password": "Pass1234!"}, format="json")
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {login.data['access']}")

    res = client.get("/api/dashboard/system/")
    assert res.status_code == status.HTTP_200_OK
    assert res.data["total_pharmacies"] >= 1
    assert Decimal(res.data["total_network_stock_value"]) == Decimal("300.00")
    assert len(res.data["pharmacy_breakdown"]) >= 1

    # Assign a newly created user to pharmacy via /api/users/
    u_res = client.post("/api/users/", {
        "email": "newstaff@erp.et",
        "full_name": "New Staff",
        "role": "inventory_staff",
        "password": "Password123!",
        "password_confirm": "Password123!",
        "pharmacy_id": str(ph.pk),
    }, format="json")
    assert u_res.status_code == status.HTTP_201_CREATED
    assert PharmacyMembership.objects.filter(user__email="newstaff@erp.et", pharmacy=ph, is_active=True).exists()


def test_inventory_summary_and_alerts_feed(erp_admin_setup):
    sysadmin, padmin, ph, med = erp_admin_setup
    client = APIClient()
    login = client.post("/api/auth/login/", {"email": "pa@erp.et", "password": "Pass1234!"}, format="json")
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {login.data['access']}")

    inv_res = client.get("/api/batches/inventory-summary/")
    assert inv_res.status_code == status.HTTP_200_OK
    assert inv_res.data["count"] == 1
    assert inv_res.data["results"][0]["usable_quantity"] == 50

    alerts_res = client.get("/api/dashboard/alerts/")
    assert alerts_res.status_code == status.HTTP_200_OK
    assert "counts" in alerts_res.data


def test_seed_erp_command_is_idempotent(db):
    call_command("seed_erp")
    call_command("seed_erp")
    assert Pharmacy.objects.count() == 3
    assert User.objects.filter(role=UserRole.SYSTEM_ADMIN).exists()


def test_root_health_and_self_register_pharmacy(db):
    client = APIClient()
    root_res = client.get("/")
    assert root_res.status_code == status.HTTP_200_OK
    assert root_res.json()["status"] == "ok"

    health_res = client.get("/api/health/")
    assert health_res.status_code == status.HTTP_200_OK

    # Register user and self-onboard a pharmacy
    reg = client.post("/api/auth/register/", {
        "email": "founder@selam.et",
        "full_name": "Selam Founder",
        "password": "SelamPass99!",
        "password_confirm": "SelamPass99!",
    }, format="json")
    assert reg.status_code == status.HTTP_201_CREATED

    login = client.post("/api/auth/login/", {"email": "founder@selam.et", "password": "SelamPass99!"}, format="json")
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {login.data['access']}")

    dash_before = client.get("/api/dashboard/pharmacy/")
    assert dash_before.status_code == status.HTTP_200_OK
    assert dash_before.data["assigned"] is False

    ph_res = client.post("/api/pharmacies/register-mine/", {
        "name": "Selam Pharmacy",
        "license_number": "EFDA-SELAM-1",
        "address": "Bole",
        "city": "Addis Ababa",
        "region": "Addis Ababa",
        "phone": "+251911777777",
    }, format="json")
    assert ph_res.status_code == status.HTTP_201_CREATED

    dash_after = client.get("/api/dashboard/pharmacy/")
    assert dash_after.status_code == status.HTTP_200_OK
    assert dash_after.data["pharmacy"]["name"] == "Selam Pharmacy"
