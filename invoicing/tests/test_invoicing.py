"""Invoicing: the API (permission-gated, vendor-scoped), document numbering,
total computation, proforma-to-invoice conversion, and PDF generation."""
from rest_framework.test import APITestCase

from catalog.tests.factories import make_product, make_user, make_vendor, make_vendor_owner
from vendors.models import VendorStaff, VendorStaffRole
from invoicing.models import Client, InvoiceDocument, DocumentStatus, DocumentType
from invoicing.services.pdf import generate_pdf


def make_invoice_payload(document_type=DocumentType.INVOICE):
    return {
        "document_type": document_type,
        "client_name": "Hôtel Terrou-Bi",
        "client_phone": "+221771234567",
        "issue_date": "2026-09-24",
        "tva_rate": "18",
        "items": [
            {"description": "Coffret soin visage", "quantity": "2", "unit_price": "15000"},
            {"description": "Livraison", "quantity": "1", "unit_price": "3000"},
        ],
    }


class InvoiceDocumentAPITests(APITestCase):
    def setUp(self):
        self.vendor = make_vendor()
        self.owner = make_vendor_owner(self.vendor)
        self.client.force_authenticate(self.owner)

    def test_owner_can_create_invoice(self):
        payload = {"vendor": str(self.vendor.id), **make_invoice_payload()}
        r = self.client.post("/api/invoicing/documents/", payload, format="json")
        self.assertEqual(r.status_code, 201, r.content)
        doc = InvoiceDocument.objects.get(vendor=self.vendor)
        self.assertEqual(doc.number.split("-")[0], "FAC")
        self.assertEqual(doc.status, DocumentStatus.DRAFT)

    def test_totals_computed_from_items(self):
        payload = {"vendor": str(self.vendor.id), **make_invoice_payload()}
        r = self.client.post("/api/invoicing/documents/", payload, format="json")
        doc = InvoiceDocument.objects.get(pk=r.data["id"])
        # 2*15000 + 1*3000 = 33000 HT, TVA 18% = 5940, TTC = 38940
        self.assertEqual(doc.subtotal_ht, 33000)
        self.assertEqual(doc.tva_amount, 5940)
        self.assertEqual(doc.total_ttc, 38940)

    def test_sequential_numbering_per_type_per_year(self):
        payload = {"vendor": str(self.vendor.id), **make_invoice_payload()}
        r1 = self.client.post("/api/invoicing/documents/", payload, format="json")
        r2 = self.client.post("/api/invoicing/documents/", payload, format="json")
        n1 = InvoiceDocument.objects.get(pk=r1.data["id"]).number
        n2 = InvoiceDocument.objects.get(pk=r2.data["id"]).number
        self.assertEqual(n1, "FAC-2026-001")
        self.assertEqual(n2, "FAC-2026-002")

    def test_proforma_gets_its_own_numbering_sequence(self):
        inv_payload = {"vendor": str(self.vendor.id), **make_invoice_payload(DocumentType.INVOICE)}
        pro_payload = {"vendor": str(self.vendor.id), **make_invoice_payload(DocumentType.PROFORMA)}
        r1 = self.client.post("/api/invoicing/documents/", inv_payload, format="json")
        r2 = self.client.post("/api/invoicing/documents/", pro_payload, format="json")
        n1 = InvoiceDocument.objects.get(pk=r1.data["id"]).number
        n2 = InvoiceDocument.objects.get(pk=r2.data["id"]).number
        self.assertEqual(n1, "FAC-2026-001")
        self.assertEqual(n2, "PRO-2026-001")

    def test_staff_without_orders_permission_cannot_create(self):
        staff_user = make_user()
        VendorStaff.objects.create(
            vendor=self.vendor, user=staff_user, role=VendorStaffRole.STAFF, can_manage_orders=False,
        )
        self.client.force_authenticate(staff_user)
        payload = {"vendor": str(self.vendor.id), **make_invoice_payload()}
        r = self.client.post("/api/invoicing/documents/", payload, format="json")
        self.assertEqual(r.status_code, 403)

    def test_staff_with_orders_permission_can_create(self):
        staff_user = make_user()
        VendorStaff.objects.create(
            vendor=self.vendor, user=staff_user, role=VendorStaffRole.STAFF, can_manage_orders=True,
        )
        self.client.force_authenticate(staff_user)
        payload = {"vendor": str(self.vendor.id), **make_invoice_payload()}
        r = self.client.post("/api/invoicing/documents/", payload, format="json")
        self.assertEqual(r.status_code, 201, r.content)

    def test_cannot_edit_non_draft_document(self):
        payload = {"vendor": str(self.vendor.id), **make_invoice_payload()}
        r = self.client.post("/api/invoicing/documents/", payload, format="json")
        doc_id = r.data["id"]
        self.client.post(f"/api/invoicing/documents/{doc_id}/mark_sent/")
        r2 = self.client.patch(f"/api/invoicing/documents/{doc_id}/", {"client_name": "Nouveau nom"}, format="json")
        self.assertEqual(r2.status_code, 400)

    def test_cannot_delete_non_draft_document(self):
        payload = {"vendor": str(self.vendor.id), **make_invoice_payload()}
        r = self.client.post("/api/invoicing/documents/", payload, format="json")
        doc_id = r.data["id"]
        self.client.post(f"/api/invoicing/documents/{doc_id}/mark_sent/")
        r2 = self.client.delete(f"/api/invoicing/documents/{doc_id}/")
        self.assertEqual(r2.status_code, 400)

    def test_proforma_cannot_be_marked_paid_directly(self):
        payload = {"vendor": str(self.vendor.id), **make_invoice_payload(DocumentType.PROFORMA)}
        r = self.client.post("/api/invoicing/documents/", payload, format="json")
        doc_id = r.data["id"]
        r2 = self.client.post(f"/api/invoicing/documents/{doc_id}/mark_paid/")
        self.assertEqual(r2.status_code, 400)

    def test_convert_proforma_to_invoice(self):
        payload = {"vendor": str(self.vendor.id), **make_invoice_payload(DocumentType.PROFORMA)}
        r = self.client.post("/api/invoicing/documents/", payload, format="json")
        proforma_id = r.data["id"]

        r2 = self.client.post(f"/api/invoicing/documents/{proforma_id}/convert_to_invoice/")
        self.assertEqual(r2.status_code, 201, r2.content)
        self.assertEqual(r2.data["document_type"], DocumentType.INVOICE)
        self.assertEqual(r2.data["total_ttc"], "38940.00")

        proforma = InvoiceDocument.objects.get(pk=proforma_id)
        self.assertEqual(proforma.status, DocumentStatus.CONVERTED)
        invoice = InvoiceDocument.objects.get(pk=r2.data["id"])
        self.assertEqual(invoice.converted_from_id, proforma.id)
        self.assertEqual(invoice.items.count(), 2)

    def test_cannot_convert_invoice(self):
        payload = {"vendor": str(self.vendor.id), **make_invoice_payload(DocumentType.INVOICE)}
        r = self.client.post("/api/invoicing/documents/", payload, format="json")
        r2 = self.client.post(f"/api/invoicing/documents/{r.data['id']}/convert_to_invoice/")
        self.assertEqual(r2.status_code, 400)

    def test_cannot_convert_already_converted_proforma(self):
        payload = {"vendor": str(self.vendor.id), **make_invoice_payload(DocumentType.PROFORMA)}
        r = self.client.post("/api/invoicing/documents/", payload, format="json")
        doc_id = r.data["id"]
        self.client.post(f"/api/invoicing/documents/{doc_id}/convert_to_invoice/")
        r2 = self.client.post(f"/api/invoicing/documents/{doc_id}/convert_to_invoice/")
        self.assertEqual(r2.status_code, 400)

    def test_summary_endpoint(self):
        from datetime import date

        payload = {"vendor": str(self.vendor.id), **make_invoice_payload(DocumentType.INVOICE)}
        payload["issue_date"] = date.today().isoformat()
        self.client.post("/api/invoicing/documents/", payload, format="json")
        r = self.client.get(f"/api/invoicing/documents/summary/?vendor={self.vendor.id}")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.data["month_invoiced_total"], 38940)
        self.assertIn("has_legal_identity", r.data)

    def test_generate_pdf_saves_file(self):
        payload = {"vendor": str(self.vendor.id), **make_invoice_payload()}
        r = self.client.post("/api/invoicing/documents/", payload, format="json")
        doc_id = r.data["id"]
        r2 = self.client.post(f"/api/invoicing/documents/{doc_id}/generate_pdf/")
        self.assertEqual(r2.status_code, 200, r2.content)
        self.assertIsNotNone(r2.data["pdf_url"])
        doc = InvoiceDocument.objects.get(pk=doc_id)
        self.assertTrue(doc.pdf_file.name.endswith(".pdf"))

    def test_generate_pdf_bytes_are_a_valid_pdf(self):
        payload = {"vendor": str(self.vendor.id), **make_invoice_payload()}
        r = self.client.post("/api/invoicing/documents/", payload, format="json")
        doc = InvoiceDocument.objects.get(pk=r.data["id"])
        pdf_file = generate_pdf(doc)
        content = pdf_file.read()
        self.assertTrue(content.startswith(b"%PDF"))

    def test_other_vendor_cannot_see_document(self):
        other_vendor = make_vendor()
        other_owner = make_vendor_owner(other_vendor)
        payload = {"vendor": str(self.vendor.id), **make_invoice_payload()}
        r = self.client.post("/api/invoicing/documents/", payload, format="json")
        doc_id = r.data["id"]

        self.client.force_authenticate(other_owner)
        r2 = self.client.get(f"/api/invoicing/documents/{doc_id}/")
        self.assertEqual(r2.status_code, 404)

    def test_line_can_reference_a_real_product_and_variant(self):
        product = make_product(self.vendor, name="Huile Barbe", price="6500")
        variant = product.variants.first()
        payload = {
            "vendor": str(self.vendor.id),
            "document_type": DocumentType.INVOICE,
            "client_name": "Client Test",
            "issue_date": "2026-09-24",
            "tva_rate": "18",
            "items": [
                {"product": str(product.id), "variant": str(variant.id), "description": "Huile Barbe", "quantity": "2", "unit_price": "6500"},
            ],
        }
        r = self.client.post("/api/invoicing/documents/", payload, format="json")
        self.assertEqual(r.status_code, 201, r.content)
        doc = InvoiceDocument.objects.get(pk=r.data["id"])
        item = doc.items.first()
        self.assertEqual(item.product_id, product.id)
        self.assertEqual(item.variant_id, variant.id)

    def test_cannot_invoice_another_vendors_product(self):
        other_vendor = make_vendor()
        other_product = make_product(other_vendor, name="Produit Concurrent", price="5000")
        payload = {
            "vendor": str(self.vendor.id),
            "document_type": DocumentType.INVOICE,
            "client_name": "Client Test",
            "issue_date": "2026-09-24",
            "tva_rate": "18",
            "items": [
                {"product": str(other_product.id), "description": "Produit Concurrent", "quantity": "1", "unit_price": "5000"},
            ],
        }
        r = self.client.post("/api/invoicing/documents/", payload, format="json")
        self.assertEqual(r.status_code, 400)

    def test_percent_discount_reduces_line_total(self):
        payload = {
            "vendor": str(self.vendor.id),
            "document_type": DocumentType.INVOICE,
            "client_name": "Client Test",
            "issue_date": "2026-09-24",
            "tva_rate": "0",
            "items": [
                {"description": "Article", "quantity": "2", "unit_price": "10000", "discount_type": "PERCENT", "discount_value": "10"},
            ],
        }
        r = self.client.post("/api/invoicing/documents/", payload, format="json")
        self.assertEqual(r.status_code, 201, r.content)
        doc = InvoiceDocument.objects.get(pk=r.data["id"])
        item = doc.items.first()
        # 2*10000 = 20000 gross, -10% = 18000
        self.assertEqual(item.line_total, 18000)
        self.assertEqual(doc.subtotal_ht, 18000)

    def test_fixed_amount_discount_reduces_line_total(self):
        payload = {
            "vendor": str(self.vendor.id),
            "document_type": DocumentType.INVOICE,
            "client_name": "Client Test",
            "issue_date": "2026-09-24",
            "tva_rate": "0",
            "items": [
                {"description": "Article", "quantity": "1", "unit_price": "10000", "discount_type": "AMOUNT", "discount_value": "1500"},
            ],
        }
        r = self.client.post("/api/invoicing/documents/", payload, format="json")
        doc = InvoiceDocument.objects.get(pk=r.data["id"])
        item = doc.items.first()
        self.assertEqual(item.line_total, 8500)

    def test_discount_cannot_make_line_total_negative(self):
        payload = {
            "vendor": str(self.vendor.id),
            "document_type": DocumentType.INVOICE,
            "client_name": "Client Test",
            "issue_date": "2026-09-24",
            "tva_rate": "0",
            "items": [
                {"description": "Article", "quantity": "1", "unit_price": "1000", "discount_type": "AMOUNT", "discount_value": "9999"},
            ],
        }
        r = self.client.post("/api/invoicing/documents/", payload, format="json")
        doc = InvoiceDocument.objects.get(pk=r.data["id"])
        item = doc.items.first()
        self.assertEqual(item.line_total, 0)

    def test_default_tva_rate_prefills_from_vendor_settings(self):
        self.vendor.default_tva_rate = 10
        self.vendor.save(update_fields=["default_tva_rate"])
        r = self.client.get(f"/api/vendors/{self.vendor.slug}/")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(str(r.data["default_tva_rate"]), "10.00")


class ClientAPITests(APITestCase):
    def setUp(self):
        self.vendor = make_vendor()
        self.owner = make_vendor_owner(self.vendor)
        self.client.force_authenticate(self.owner)

    def test_owner_can_create_client(self):
        r = self.client.post("/api/invoicing/clients/", {
            "vendor": str(self.vendor.id), "name": "Hôtel Terrou-Bi", "phone": "+221771234567",
        }, format="json")
        self.assertEqual(r.status_code, 201, r.content)
        self.assertEqual(Client.objects.filter(vendor=self.vendor).count(), 1)

    def test_staff_without_orders_permission_cannot_create_client(self):
        staff_user = make_user()
        VendorStaff.objects.create(
            vendor=self.vendor, user=staff_user, role=VendorStaffRole.STAFF, can_manage_orders=False,
        )
        self.client.force_authenticate(staff_user)
        r = self.client.post("/api/invoicing/clients/", {
            "vendor": str(self.vendor.id), "name": "Client X",
        }, format="json")
        self.assertEqual(r.status_code, 403)

    def test_other_vendor_cannot_see_client(self):
        other_vendor = make_vendor()
        other_owner = make_vendor_owner(other_vendor)
        r = self.client.post("/api/invoicing/clients/", {
            "vendor": str(self.vendor.id), "name": "Client Privé",
        }, format="json")
        client_id = r.data["id"]

        self.client.force_authenticate(other_owner)
        r2 = self.client.get(f"/api/invoicing/clients/{client_id}/")
        self.assertEqual(r2.status_code, 404)

    def test_search_filters_by_name(self):
        self.client.post("/api/invoicing/clients/", {"vendor": str(self.vendor.id), "name": "Institut Lingeer"}, format="json")
        self.client.post("/api/invoicing/clients/", {"vendor": str(self.vendor.id), "name": "Hôtel Terrou-Bi"}, format="json")
        r = self.client.get(f"/api/invoicing/clients/?vendor={self.vendor.id}&search=Lingeer")
        results = r.data["results"]
        self.assertEqual(len(results), 1)
        self.assertEqual(results[0]["name"], "Institut Lingeer")

    def test_invoice_can_reference_a_saved_client(self):
        r = self.client.post("/api/invoicing/clients/", {
            "vendor": str(self.vendor.id), "name": "Institut Lingeer", "phone": "+221771234567",
        }, format="json")
        client_id = r.data["id"]
        payload = {
            "vendor": str(self.vendor.id),
            "document_type": DocumentType.INVOICE,
            "client": client_id,
            "client_name": "Institut Lingeer",
            "client_phone": "+221771234567",
            "issue_date": "2026-09-24",
            "tva_rate": "18",
            "items": [{"description": "Service", "quantity": "1", "unit_price": "10000"}],
        }
        r2 = self.client.post("/api/invoicing/documents/", payload, format="json")
        self.assertEqual(r2.status_code, 201, r2.content)
        doc = InvoiceDocument.objects.get(pk=r2.data["id"])
        self.assertEqual(str(doc.client_id), client_id)

    def test_cannot_reference_another_vendors_client(self):
        other_vendor = make_vendor()
        other_client = Client.objects.create(vendor=other_vendor, name="Client Concurrent")
        payload = {
            "vendor": str(self.vendor.id),
            "document_type": DocumentType.INVOICE,
            "client": str(other_client.id),
            "client_name": "Client Concurrent",
            "issue_date": "2026-09-24",
            "tva_rate": "18",
            "items": [{"description": "Service", "quantity": "1", "unit_price": "10000"}],
        }
        r = self.client.post("/api/invoicing/documents/", payload, format="json")
        self.assertEqual(r.status_code, 400)
