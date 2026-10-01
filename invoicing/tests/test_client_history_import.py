"""Client edit, order/invoice history, backfill-from-orders, and the
Odoo-style spreadsheet import (preview -> mapping -> import)."""
import io

import openpyxl
from rest_framework.test import APITestCase

from catalog.models import Order, PaymentMethod
from catalog.tests.factories import make_order, make_product, make_vendor, make_vendor_owner
from invoicing.models import Client, DocumentType
from invoicing.services.import_clients import guess_mapping


class ClientEditTests(APITestCase):
    def setUp(self):
        self.vendor = make_vendor()
        self.owner = make_vendor_owner(self.vendor)
        self.client.force_authenticate(self.owner)
        self.record = Client.objects.create(vendor=self.vendor, name="Awa Ba", phone="770001111")

    def test_owner_can_edit_client(self):
        r = self.client.patch(f"/api/invoicing/clients/{self.record.id}/", {"name": "Awa Ba Diop"}, format="json")
        self.assertEqual(r.status_code, 200, r.content)
        self.record.refresh_from_db()
        self.assertEqual(self.record.name, "Awa Ba Diop")

    def test_cannot_edit_to_a_phone_already_used_by_another_client(self):
        Client.objects.create(vendor=self.vendor, name="Other", phone="770002222")
        r = self.client.patch(f"/api/invoicing/clients/{self.record.id}/", {"phone": "770002222"}, format="json")
        self.assertEqual(r.status_code, 400, r.content)

    def test_cannot_create_duplicate_phone_for_same_vendor(self):
        r = self.client.post("/api/invoicing/clients/", {
            "vendor": str(self.vendor.id), "name": "Duplicate", "phone": "770001111",
        }, format="json")
        self.assertEqual(r.status_code, 400, r.content)

    def test_same_phone_allowed_across_different_vendors(self):
        other_vendor = make_vendor()
        other_owner = make_vendor_owner(other_vendor)
        self.client.force_authenticate(other_owner)
        r = self.client.post("/api/invoicing/clients/", {
            "vendor": str(other_vendor.id), "name": "Same Phone Elsewhere", "phone": "770001111",
        }, format="json")
        self.assertEqual(r.status_code, 201, r.content)


class ClientOrderHistoryTests(APITestCase):
    def setUp(self):
        self.vendor = make_vendor()
        self.owner = make_vendor_owner(self.vendor)
        self.client.force_authenticate(self.owner)
        self.product = make_product(self.vendor, price="5000")

    def test_orders_action_returns_matching_order_history(self):
        order = make_order(vendors_products=[(self.product, 2)], payment_method=PaymentMethod.CASH)
        Order.objects.filter(pk=order.pk).update(customer_phone="770003333", customer_name="Fatou Sow")
        record = Client.objects.create(vendor=self.vendor, name="Fatou Sow", phone="770003333")

        r = self.client.get(f"/api/invoicing/clients/{record.id}/orders/")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(len(r.data["orders"]), 1)
        self.assertEqual(r.data["orders"][0]["order_number"], order.order_number)
        self.assertEqual(r.data["documents"], [])

    def test_client_with_no_phone_has_empty_order_history(self):
        record = Client.objects.create(vendor=self.vendor, name="No Phone Client")
        r = self.client.get(f"/api/invoicing/clients/{record.id}/orders/")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.data["orders"], [])

    def test_includes_linked_invoice_documents(self):
        record = Client.objects.create(vendor=self.vendor, name="Institut Lingeer", phone="770004444")
        self.client.post("/api/invoicing/documents/", {
            "vendor": str(self.vendor.id),
            "document_type": DocumentType.INVOICE,
            "client": str(record.id),
            "client_name": "Institut Lingeer",
            "issue_date": "2026-09-24",
            "tva_rate": "18",
            "items": [{"description": "Service", "quantity": "1", "unit_price": "10000"}],
        }, format="json")
        r = self.client.get(f"/api/invoicing/clients/{record.id}/orders/")
        self.assertEqual(len(r.data["documents"]), 1)

    def test_other_vendor_cannot_view_history(self):
        record = Client.objects.create(vendor=self.vendor, name="Private Client", phone="770005555")
        other_owner = make_vendor_owner(make_vendor())
        self.client.force_authenticate(other_owner)
        r = self.client.get(f"/api/invoicing/clients/{record.id}/orders/")
        self.assertEqual(r.status_code, 404)


class BackfillFromOrdersTests(APITestCase):
    def setUp(self):
        self.vendor = make_vendor()
        self.owner = make_vendor_owner(self.vendor)
        self.client.force_authenticate(self.owner)
        self.product = make_product(self.vendor, price="5000")

    def test_creates_client_rows_from_past_orders(self):
        order = make_order(vendors_products=[(self.product, 1)], payment_method=PaymentMethod.CASH)
        Order.objects.filter(pk=order.pk).update(customer_phone="770006666", customer_name="Khady Diallo")

        r = self.client.post("/api/invoicing/clients/backfill_from_orders/", {"vendor": str(self.vendor.id)}, format="json")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.data["created"], 1)
        self.assertTrue(Client.objects.filter(vendor=self.vendor, phone="770006666", name="Khady Diallo").exists())

    def test_idempotent_does_not_duplicate_on_rerun(self):
        order = make_order(vendors_products=[(self.product, 1)], payment_method=PaymentMethod.CASH)
        Order.objects.filter(pk=order.pk).update(customer_phone="770007777")

        self.client.post("/api/invoicing/clients/backfill_from_orders/", {"vendor": str(self.vendor.id)}, format="json")
        r2 = self.client.post("/api/invoicing/clients/backfill_from_orders/", {"vendor": str(self.vendor.id)}, format="json")
        self.assertEqual(r2.data["created"], 0)
        self.assertEqual(Client.objects.filter(vendor=self.vendor, phone="770007777").count(), 1)

    def test_does_not_overwrite_an_already_existing_client_with_same_phone(self):
        Client.objects.create(vendor=self.vendor, name="Already Edited Name", phone="770008888")
        order = make_order(vendors_products=[(self.product, 1)], payment_method=PaymentMethod.CASH)
        Order.objects.filter(pk=order.pk).update(customer_phone="770008888", customer_name="Original Order Name")

        self.client.post("/api/invoicing/clients/backfill_from_orders/", {"vendor": str(self.vendor.id)}, format="json")
        record = Client.objects.get(vendor=self.vendor, phone="770008888")
        self.assertEqual(record.name, "Already Edited Name")


class GuessMappingTests(APITestCase):
    def test_guesses_common_french_headers(self):
        mapping = guess_mapping(["Nom du client", "Téléphone", "Email", "Adresse", "Commentaires"])
        self.assertEqual(mapping["Nom du client"], "name")
        self.assertEqual(mapping["Téléphone"], "phone")
        self.assertEqual(mapping["Email"], "email")
        self.assertEqual(mapping["Adresse"], "address")
        self.assertEqual(mapping["Commentaires"], "notes")

    def test_unrecognized_header_maps_to_none(self):
        mapping = guess_mapping(["Nom du client", "Code postal interne XYZ"])
        self.assertIsNone(mapping["Code postal interne XYZ"])

    def test_does_not_assign_the_same_field_twice(self):
        mapping = guess_mapping(["Nom", "Name"])
        mapped_fields = [v for v in mapping.values() if v]
        self.assertEqual(len(mapped_fields), 1)


def _make_xlsx(headers, rows):
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.append(headers)
    for row in rows:
        ws.append(row)
    buf = io.BytesIO()
    wb.save(buf)
    buf.seek(0)
    buf.name = "clients.xlsx"
    return buf


class ImportFlowTests(APITestCase):
    def setUp(self):
        self.vendor = make_vendor()
        self.owner = make_vendor_owner(self.vendor)
        self.client.force_authenticate(self.owner)

    def test_preview_returns_guessed_mapping_and_rows(self):
        f = _make_xlsx(
            ["Nom", "Téléphone", "Email"],
            [["Awa Ba", "770001111", "awa@example.com"], ["Fatou Sow", "770002222", ""]],
        )
        r = self.client.post("/api/invoicing/clients/import_preview/", {"vendor": str(self.vendor.id), "file": f}, format="multipart")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.data["mapping"]["Nom"], "name")
        self.assertEqual(r.data["mapping"]["Téléphone"], "phone")
        self.assertEqual(r.data["total_rows"], 2)

    def test_import_creates_clients_with_confirmed_mapping(self):
        f = _make_xlsx(
            ["Nom", "Téléphone"],
            [["Awa Ba", "770001111"], ["Fatou Sow", "770002222"]],
        )
        mapping = '{"Nom": "name", "Téléphone": "phone"}'
        r = self.client.post("/api/invoicing/clients/import_file/", {
            "vendor": str(self.vendor.id), "file": f, "mapping": mapping,
        }, format="multipart")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.data["created"], 2)
        self.assertEqual(Client.objects.filter(vendor=self.vendor).count(), 2)

    def test_import_skips_rows_matching_an_existing_phone(self):
        Client.objects.create(vendor=self.vendor, name="Existing", phone="770001111")
        f = _make_xlsx(
            ["Nom", "Téléphone"],
            [["Awa Ba Duplicate", "770001111"], ["New Client", "770009999"]],
        )
        mapping = '{"Nom": "name", "Téléphone": "phone"}'
        r = self.client.post("/api/invoicing/clients/import_file/", {
            "vendor": str(self.vendor.id), "file": f, "mapping": mapping,
        }, format="multipart")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.data["created"], 1)
        self.assertEqual(r.data["skipped_duplicate_count"], 1)
        self.assertEqual(Client.objects.filter(vendor=self.vendor).count(), 2)

    def test_import_skips_rows_with_no_name(self):
        f = _make_xlsx(
            ["Nom", "Téléphone"],
            [["", "770001111"], ["Valid Name", "770002222"]],
        )
        mapping = '{"Nom": "name", "Téléphone": "phone"}'
        r = self.client.post("/api/invoicing/clients/import_file/", {
            "vendor": str(self.vendor.id), "file": f, "mapping": mapping,
        }, format="multipart")
        self.assertEqual(r.data["created"], 1)
        self.assertEqual(r.data["skipped_no_name"], 1)

    def test_rejects_mapping_with_no_name_column(self):
        f = _make_xlsx(["Téléphone"], [["770001111"]])
        mapping = '{"Téléphone": "phone"}'
        r = self.client.post("/api/invoicing/clients/import_file/", {
            "vendor": str(self.vendor.id), "file": f, "mapping": mapping,
        }, format="multipart")
        self.assertEqual(r.status_code, 400, r.content)

    def test_other_vendor_cannot_import_for_this_vendor(self):
        other_owner = make_vendor_owner(make_vendor())
        self.client.force_authenticate(other_owner)
        f = _make_xlsx(["Nom"], [["Someone"]])
        r = self.client.post("/api/invoicing/clients/import_preview/", {"vendor": str(self.vendor.id), "file": f}, format="multipart")
        self.assertEqual(r.status_code, 403, r.content)
