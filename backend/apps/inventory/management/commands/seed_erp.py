"""
Idempotent management command to populate realistic Ethiopian Pharmacy ERP demo data.
Usage: python manage.py seed_erp
"""
from datetime import timedelta
from decimal import Decimal
from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone

from apps.accounts.models import User, PharmacyMembership, UserRole
from apps.pharmacies.models import Pharmacy, PharmacyMedicine
from apps.medicines.models import Category, Medicine, DosageForm
from apps.inventory.models import Batch, StockMovement, MovementType, SystemConfig
from apps.inventory.services import compute_batch_status
from apps.procurement.models import Supplier, PurchaseOrder, PurchaseOrderItem, POStatus
from apps.sales.models import Customer, SaleInvoice, SaleInvoiceItem, SaleType, PaymentMethod, PaymentStatus
from apps.transfers.models import StockTransfer, StockTransferItem, TransferStatus
from apps.finance.models import Expense, ExpenseCategory


class Command(BaseCommand):
    help = "Seed realistic Ethiopian Pharmacy ERP sample data (idempotent)."

    @transaction.atomic
    def handle(self, *args, **options):
        today = timezone.localdate()

        # 1. System Config
        SystemConfig.get()

        # 2. Users
        sysadmin, created = User.objects.get_or_create(
            email="admin@medtracker.et",
            defaults={
                "full_name": "Dawit Bekele (System Admin)",
                "phone": "+251911000001",
                "role": UserRole.SYSTEM_ADMIN,
                "is_staff": True,
                "is_superuser": True,
            },
        )
        if created:
            sysadmin.set_password("Admin123!")
            sysadmin.save()

        # 3. Pharmacies
        pharmacies_data = [
            {
                "license_number": "EFDA-AA-1001",
                "name": "Addis Care Pharmacy",
                "address": "Bole Medhanialem, Cameroon St",
                "city": "Addis Ababa",
                "region": "Addis Ababa",
                "phone": "+251116620101",
                "email": "contact@addiscare.et",
                "expiry_warning_days": 90,
                "stale_stock_days": 30,
                "operating_hours": {"mon_fri": "08:00-21:00", "sat": "08:30-20:00", "sun": "09:00-18:00"},
            },
            {
                "license_number": "EFDA-OR-2002",
                "name": "Adama MedHub Pharmacy",
                "address": "Franko Main Road, Kebele 04",
                "city": "Adama",
                "region": "Oromia",
                "phone": "+251221114500",
                "email": "info@adamamedhub.et",
                "expiry_warning_days": 90,
                "stale_stock_days": 30,
                "operating_hours": {"mon_sat": "08:00-20:00"},
            },
            {
                "license_number": "EFDA-SD-3003",
                "name": "Hawassa Central Pharmacy",
                "address": "Piassa Main Avenue",
                "city": "Hawassa",
                "region": "Sidama",
                "phone": "+251462208899",
                "email": "hello@hawassacentral.et",
                "expiry_warning_days": 60,
                "stale_stock_days": 21,
                "operating_hours": {"mon_sun": "08:00-22:00"},
            },
        ]
        pharmacies = []
        for pdata in pharmacies_data:
            ph, _ = Pharmacy.objects.get_or_create(
                license_number=pdata["license_number"], defaults=pdata
            )
            pharmacies.append(ph)
        ph_addis, ph_adama, ph_hawassa = pharmacies

        # Pharmacy Staff
        staff_specs = [
            ("bole.admin@medtracker.et", "Hanna Tadesse", "+251911223344", UserRole.PHARMACY_ADMIN, ph_addis, "Pharm123!"),
            ("bole.staff@medtracker.et", "Yonas Alemu", "+251911223355", UserRole.INVENTORY_STAFF, ph_addis, "Staff123!"),
            ("adama.admin@medtracker.et", "Meron Girma", "+251912334455", UserRole.PHARMACY_ADMIN, ph_adama, "Pharm123!"),
            ("hawassa.admin@medtracker.et", "Samuel Tesfaye", "+251913445566", UserRole.PHARMACY_ADMIN, ph_hawassa, "Pharm123!"),
        ]
        users_map = {}
        for email, name, phone, role, ph, pwd in staff_specs:
            u, u_created = User.objects.get_or_create(
                email=email,
                defaults={"full_name": name, "phone": phone, "role": role},
            )
            if u_created:
                u.set_password(pwd)
                u.save()
            PharmacyMembership.objects.get_or_create(
                user=u, pharmacy=ph, defaults={"role": role, "is_active": True}
            )
            users_map[email] = u

        bole_admin = users_map["bole.admin@medtracker.et"]
        bole_staff = users_map["bole.staff@medtracker.et"]
        adama_admin = users_map["adama.admin@medtracker.et"]

        # 4. Categories & Medicines
        cat_names = [
            ("Antibiotics", "Bacterial infection treatments"),
            ("Analgesics", "Pain & fever relief medications"),
            ("Antihypertensives", "Blood pressure management"),
            ("Antidiabetics", "Blood glucose management"),
            ("Antimalarials", "Malaria prevention & treatment"),
            ("Respiratory", "Asthma & respiratory care"),
            ("Gastrointestinal", "Acid reflux & digestive care"),
            ("Vitamins & Supplements", "Nutritional supplements"),
        ]
        cats = {}
        for cname, cdesc in cat_names:
            c, _ = Category.objects.get_or_create(name=cname, defaults={"description": cdesc})
            cats[cname] = c

        med_specs = [
            ("Amoxicillin", "Amoxil", "500mg", DosageForm.CAPSULE, "Antibiotics", True, "capsule"),
            ("Azithromycin", "Zithromax", "500mg", DosageForm.TABLET, "Antibiotics", True, "tablet"),
            ("Ciprofloxacin", "Cipro", "500mg", DosageForm.TABLET, "Antibiotics", True, "tablet"),
            ("Paracetamol", "Panadol", "500mg", DosageForm.TABLET, "Analgesics", False, "tablet"),
            ("Ibuprofen", "Brufen", "400mg", DosageForm.TABLET, "Analgesics", False, "tablet"),
            ("Diclofenac Sodium", "Voltaren", "50mg", DosageForm.TABLET, "Analgesics", False, "tablet"),
            ("Amlodipine", "Norvasc", "5mg", DosageForm.TABLET, "Antihypertensives", True, "tablet"),
            ("Enalapril", "Vasotec", "10mg", DosageForm.TABLET, "Antihypertensives", True, "tablet"),
            ("Metformin", "Glucophage", "500mg", DosageForm.TABLET, "Antidiabetics", True, "tablet"),
            ("Insulin Glargine", "Lantus", "100IU/ml", DosageForm.INJECTION, "Antidiabetics", True, "pen"),
            ("Artemether-Lumefantrine", "Coartem", "20/120mg", DosageForm.TABLET, "Antimalarials", True, "pack"),
            ("Salbutamol", "Ventolin", "100mcg", DosageForm.INHALER, "Respiratory", True, "inhaler"),
            ("Omeprazole", "Losec", "20mg", DosageForm.CAPSULE, "Gastrointestinal", False, "capsule"),
            ("ORS (Oral Rehydration Salts)", "Hydralyte", "20.5g", DosageForm.OTHER, "Gastrointestinal", False, "sachet"),
            ("Ascorbic Acid (Vitamin C)", "Redoxon", "500mg", DosageForm.TABLET, "Vitamins & Supplements", False, "tablet"),
            ("Ferrous Sulfate + Folic Acid", "Ferrofol", "200mg/0.4mg", DosageForm.TABLET, "Vitamins & Supplements", False, "tablet"),
        ]
        meds = {}
        for gen, brand, strength, form, cname, rx, uom in med_specs:
            m, _ = Medicine.objects.get_or_create(
                generic_name=gen,
                strength=strength,
                dosage_form=form,
                defaults={
                    "brand_name": brand,
                    "category": cats[cname],
                    "requires_prescription": rx,
                    "unit_of_measure": uom,
                },
            )
            meds[gen] = m

        # 5. Suppliers
        suppliers_data = [
            ("SUP-EPSS", "Ethiopian Pharmaceuticals Supply Service", "Abebe Bikila", "+251112751770", "Addis Ababa", "Net 30", 3),
            ("SUP-JULP", "Julphar Ethiopia", "Sara Mekonnen", "+251114712233", "Addis Ababa", "Net 15", 2),
            ("SUP-CADI", "Cadila Pharmaceuticals Ethiopia", "Tewodros Hailu", "+251116478899", "Gelan", "Net 30", 4),
            ("SUP-ADPH", "Addis Pharma Distribution", "Kebede Worku", "+251911654321", "Addis Ababa", "Cash on Delivery", 1),
        ]
        suppliers = {}
        for code, name, contact, phone, city, terms, lead in suppliers_data:
            s, _ = Supplier.objects.get_or_create(
                code=code,
                defaults={
                    "name": name,
                    "contact_person": contact,
                    "phone": phone,
                    "city": city,
                    "payment_terms": terms,
                    "lead_time_days": lead,
                },
            )
            suppliers[code] = s

        # 6. Thresholds
        for ph in pharmacies:
            for gen, med in meds.items():
                PharmacyMedicine.objects.get_or_create(
                    pharmacy=ph,
                    medicine=med,
                    defaults={"minimum_stock_threshold": 40, "is_tracked": True},
                )

        # 7. Batches (only seed if no batches exist yet to avoid duplicating on re-runs)
        if not Batch.objects.exists():
            batch_specs = [
                # Addis Care Pharmacy
                (ph_addis, "Amoxicillin", "AMX-2026-A1", 240, today + timedelta(days=320), "EPSS", Decimal("8.50"), bole_admin),
                (ph_addis, "Amoxicillin", "AMX-2026-EXP1", 35, today + timedelta(days=25), "Julphar", Decimal("8.00"), bole_admin),
                (ph_addis, "Paracetamol", "PCM-2026-01", 500, today + timedelta(days=420), "Cadila", Decimal("2.10"), bole_staff),
                (ph_addis, "Azithromycin", "AZM-2026-01", 22, today + timedelta(days=210), "EPSS", Decimal("18.00"), bole_admin),  # low stock
                (ph_addis, "Metformin", "MET-2026-01", 180, today + timedelta(days=290), "Julphar", Decimal("4.50"), bole_admin),
                (ph_addis, "Omeprazole", "OMP-2026-01", 150, today + timedelta(days=45), "Addis Pharma", Decimal("5.00"), bole_staff),  # expiring soon
                (ph_addis, "Ibuprofen", "IBU-2025-OLD", 18, today - timedelta(days=12), "Cadila", Decimal("3.20"), bole_staff),  # expired
                (ph_addis, "Salbutamol", "SLB-2026-01", 45, today + timedelta(days=180), "EPSS", Decimal("145.00"), bole_admin),
                (ph_addis, "Insulin Glargine", "INS-2026-01", 30, today + timedelta(days=150), "EPSS", Decimal("620.00"), bole_admin),
                (ph_addis, "Artemether-Lumefantrine", "COA-2026-01", 120, today + timedelta(days=260), "EPSS", Decimal("45.00"), bole_admin),
                # Adama MedHub
                (ph_adama, "Amoxicillin", "ADM-AMX-01", 160, today + timedelta(days=280), "EPSS", Decimal("8.40"), adama_admin),
                (ph_adama, "Paracetamol", "ADM-PCM-01", 300, today + timedelta(days=350), "Cadila", Decimal("2.20"), adama_admin),
                (ph_adama, "Amlodipine", "ADM-AML-01", 15, today + timedelta(days=200), "Julphar", Decimal("6.00"), adama_admin),  # low stock
                (ph_adama, "Ciprofloxacin", "ADM-CIP-01", 90, today + timedelta(days=30), "EPSS", Decimal("12.00"), adama_admin),  # expiring soon
                # Hawassa Central
                (ph_hawassa, "Paracetamol", "HAW-PCM-01", 420, today + timedelta(days=390), "Cadila", Decimal("2.05"), sysadmin),
                (ph_hawassa, "Omeprazole", "HAW-OMP-01", 210, today + timedelta(days=240), "Addis Pharma", Decimal("4.90"), sysadmin),
            ]
            created_batches = {}
            for ph, mname, bnum, qty, exp, sup_name, cost, creator in batch_specs:
                b = Batch(
                    pharmacy=ph,
                    medicine=meds[mname],
                    batch_number=bnum,
                    quantity=qty,
                    received_date=today - timedelta(days=14),
                    expiry_date=exp,
                    supplier=sup_name,
                    unit_cost=cost,
                    created_by=creator,
                )
                b.status = compute_batch_status(b, warning_days=ph.expiry_warning_days)
                b.save()
                created_batches[bnum] = b
                StockMovement.objects.create(
                    pharmacy=ph,
                    medicine=meds[mname],
                    batch=b,
                    movement_type=MovementType.RECEIVED,
                    quantity=qty,
                    unit_price=cost,
                    reference_number=f"INIT-{bnum}",
                    notes="Initial opening stock",
                    performed_by=creator,
                    is_approved=True,
                )

            # 8. Customers & Sales Invoices
            cust1, _ = Customer.objects.get_or_create(
                pharmacy=ph_addis,
                phone="+251911778899",
                defaults={"full_name": "Tigist Haile", "address": "Bole Atlas", "allergies": "None known"},
            )
            cust2, _ = Customer.objects.get_or_create(
                pharmacy=ph_addis,
                phone="+251911998877",
                defaults={"full_name": "Bereket Assefa", "address": "CMC Michael", "allergies": "Penicillin"},
            )

            sample_invoices = [
                (ph_addis, cust1, "Tigist Haile", SaleType.DISPENSE, "RX-9012", PaymentMethod.TELEBIRR, "AMX-2026-A1", 10, Decimal("14.00"), 3),
                (ph_addis, None, "Walk-in Customer", SaleType.RETAIL, "", PaymentMethod.CASH, "PCM-2026-01", 20, Decimal("4.50"), 2),
                (ph_addis, cust2, "Bereket Assefa", SaleType.DISPENSE, "RX-9045", PaymentMethod.CBE_BIRR, "MET-2026-01", 30, Decimal("8.00"), 1),
                (ph_addis, None, "Walk-in Customer", SaleType.RETAIL, "", PaymentMethod.CASH, "SLB-2026-01", 2, Decimal("220.00"), 0),
                (ph_adama, None, "Walk-in Customer", SaleType.RETAIL, "", PaymentMethod.CASH, "ADM-PCM-01", 15, Decimal("4.50"), 1),
            ]
            for ph, cust, cname, stype, rx, pmethod, bnum, qty, price, days_ago in sample_invoices:
                batch = created_batches[bnum]
                line_total = Decimal(qty) * price
                inv = SaleInvoice.objects.create(
                    pharmacy=ph,
                    customer=cust,
                    customer_name=cname,
                    sale_type=stype,
                    prescription_number=rx,
                    payment_method=pmethod,
                    payment_status=PaymentStatus.PAID,
                    subtotal=line_total,
                    total_amount=line_total,
                    created_by=bole_staff if ph == ph_addis else adama_admin,
                )
                SaleInvoice.objects.filter(pk=inv.pk).update(
                    created_at=timezone.now() - timedelta(days=days_ago)
                )
                SaleInvoiceItem.objects.create(
                    invoice=inv,
                    medicine=batch.medicine,
                    batch=batch,
                    quantity=qty,
                    unit_price=price,
                    line_total=line_total,
                )
                batch.quantity -= qty
                batch.status = compute_batch_status(batch, warning_days=ph.expiry_warning_days)
                batch.save(update_fields=["quantity", "status"])
                StockMovement.objects.create(
                    pharmacy=ph,
                    medicine=batch.medicine,
                    batch=batch,
                    movement_type=MovementType.DISPENSED if stype == SaleType.DISPENSE else MovementType.SOLD,
                    quantity=-qty,
                    unit_price=price,
                    reference_number=inv.invoice_number,
                    notes=f"POS Sale ({cname})",
                    performed_by=bole_staff if ph == ph_addis else adama_admin,
                    is_approved=True,
                )

            # 9. Purchase Orders
            po1 = PurchaseOrder.objects.create(
                pharmacy=ph_addis,
                supplier=suppliers["SUP-EPSS"],
                status=POStatus.APPROVED,
                order_date=today - timedelta(days=2),
                expected_delivery_date=today + timedelta(days=2),
                notes="Urgent antibiotic & chronic care replenishment",
                created_by=bole_admin,
                approved_by=bole_admin,
                approved_at=timezone.now() - timedelta(days=1),
            )
            PurchaseOrderItem.objects.create(
                purchase_order=po1, medicine=meds["Azithromycin"], quantity_ordered=100, unit_cost=Decimal("17.50")
            )
            PurchaseOrderItem.objects.create(
                purchase_order=po1, medicine=meds["Amlodipine"], quantity_ordered=150, unit_cost=Decimal("5.80")
            )

            # 10. Inter-Pharmacy Transfer
            trf = StockTransfer.objects.create(
                from_pharmacy=ph_addis,
                to_pharmacy=ph_adama,
                status=TransferStatus.REQUESTED,
                notes="Rebalancing Paracetamol stock for Adama branch",
                requested_by=adama_admin,
            )
            StockTransferItem.objects.create(
                transfer=trf,
                medicine=meds["Paracetamol"],
                source_batch=created_batches["PCM-2026-01"],
                quantity=50,
            )

            # 11. Expenses
            Expense.objects.create(
                pharmacy=ph_addis,
                category=ExpenseCategory.RENT,
                title="Bole Branch Monthly Rent",
                amount=Decimal("45000.00"),
                expense_date=today - timedelta(days=5),
                vendor_name="Bole Commercial Plaza",
                recorded_by=bole_admin,
            )
            Expense.objects.create(
                pharmacy=ph_addis,
                category=ExpenseCategory.UTILITIES,
                title="Electricity & Cold Chain Backup Power",
                amount=Decimal("3200.00"),
                expense_date=today - timedelta(days=2),
                vendor_name="EEU",
                recorded_by=bole_admin,
            )
            Expense.objects.create(
                pharmacy=ph_adama,
                category=ExpenseCategory.SALARIES,
                title="Pharmacist & Staff Payroll",
                amount=Decimal("28500.00"),
                expense_date=today - timedelta(days=4),
                recorded_by=adama_admin,
            )

        self.stdout.write(self.style.SUCCESS("Seeded Medicine ERP data successfully!"))
        self.stdout.write("Demo accounts:")
        self.stdout.write("  System Admin   : admin@medtracker.et / Admin123!")
        self.stdout.write("  Pharmacy Admin : bole.admin@medtracker.et / Pharm123!")
        self.stdout.write("  Inventory Staff: bole.staff@medtracker.et / Staff123!")
