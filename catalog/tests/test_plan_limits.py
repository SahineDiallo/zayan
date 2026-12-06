"""Contrôle de chaque offre côté serveur (sous-projet C2, tâche 2) : produits,
caisse, clients, factures, dépenses, emplacements et actions de l'assistant.

Spec : zayan-notes/specs/2026-12-05-controle-offres-design.md (§3). La lecture
reste toujours ouverte ; seules la création et l'écriture sont refusées.
"""
import csv
import io
import json

from django.core.files.uploadedfile import SimpleUploadedFile
from rest_framework.test import APITestCase

from catalog.models import Location, Order, Product
from catalog.services.assistant import (
    _commit_add_product, _commit_register_sale, _tool_add_product, _tool_register_sale,
)
from catalog.tests.factories import make_category, make_product, make_vendor, make_vendor_owner
from invoicing.tests.test_invoicing import make_invoice_payload
from vendors.plans import VendorPlan


def csv_upload(rows):
    buffer = io.StringIO()
    csv.writer(buffer).writerows(rows)
    return SimpleUploadedFile("produits.csv", buffer.getvalue().encode("utf-8-sig"), content_type="text/csv")


HEADERS = ["Nom", "Description", "Catégorie", "Taille", "Couleur", "Prix", "Prix promo", "Stock"]
MAPPING = {
    "Nom": "name", "Description": "description", "Catégorie": "category",
    "Taille": "size", "Couleur": "color", "Prix": "price", "Prix promo": "promo_price", "Stock": "stock",
}


class PlanLimitTests(APITestCase):
    def shop(self, plan, products=0):
        vendor = make_vendor()
        vendor.plan = plan
        vendor.save()
        for _ in range(products):
            make_product(vendor)
        self.client.force_authenticate(make_vendor_owner(vendor))
        return vendor

    def assertPlanLimit(self, response, key, required_plan):
        self.assertEqual(response.status_code, 403, response.content)
        body = response.json()
        self.assertEqual((body["code"], body["key"], body["required_plan"]), ("plan_limit", key, required_plan))

    # Produits (Jànq-bi : 30)
    def test_product_create_at_limit(self):
        vendor = self.shop(VendorPlan.DIANKH_BI, products=29)
        category = make_category()
        payload = {"vendor": str(vendor.id), "name": "Savon", "description": "Savon noir",
                   "category_pkId": str(category.id)}
        self.assertEqual(self.client.post("/api/products/", payload, format="json").status_code, 201)
        self.assertPlanLimit(self.client.post("/api/products/", {**payload, "name": "Beurre"}, format="json"),
                             "products", "LINGUERE")

    def test_duplicate_at_limit(self):
        vendor = self.shop(VendorPlan.DIANKH_BI, products=30)
        product = Product.objects.filter(vendor=vendor).first()
        self.assertPlanLimit(self.client.post(f"/api/products/{product.slug}/duplicate/"), "products", "LINGUERE")

    def test_import_over_limit_imports_nothing(self):
        vendor = self.shop(VendorPlan.DIANKH_BI, products=28)
        make_category(name="Vêtements")
        rows = [[f"Article {i}", "", "Vêtements", "", "", "5000", "", "1"] for i in range(5)]
        r = self.client.post("/api/products/import_file/", {
            "vendor": str(vendor.id), "file": csv_upload([HEADERS, *rows]), "mapping": json.dumps(MAPPING),
        }, format="multipart")
        self.assertPlanLimit(r, "products", "LINGUERE")
        self.assertIn("vous pouvez encore en ajouter 2", r.json()["detail"])
        self.assertEqual(Product.objects.filter(vendor=vendor).count(), 28)

    def test_unarchive_at_limit(self):
        vendor = self.shop(VendorPlan.DIANKH_BI, products=30)
        archived = make_product(vendor)
        archived.is_archived = True
        archived.save()
        self.assertPlanLimit(self.client.patch(f"/api/products/{archived.slug}/", {"is_archived": False},
                                               format="json"), "products", "LINGUERE")
        self.assertPlanLimit(self.client.post("/api/products/bulk/", {
            "action": "unarchive", "product_ids": [str(archived.id)]}, format="json"), "products", "LINGUERE")
        Product.objects.filter(vendor=vendor, is_archived=False).first().delete()
        r = self.client.post("/api/products/bulk/", {"action": "unarchive", "product_ids": [str(archived.id)]},
                             format="json")
        self.assertEqual(r.status_code, 200, r.content)

    # Caisse
    def pos_payload(self, vendor):
        product = make_product(vendor, price="1000", stock=5)
        return {"vendor": str(vendor.id), "payment_method": "CASH", "items": [{
            "product_id": str(product.id), "variant_id": str(product.variants.first().id),
            "quantity": 1, "price": "1000"}]}

    def test_pos_sale_needs_pos(self):
        vendor = self.shop(VendorPlan.DIANKH_BI)
        self.assertPlanLimit(self.client.post("/api/orders/pos_sale/", self.pos_payload(vendor), format="json"),
                             "pos", "LINGUERE")
        vendor = self.shop(VendorPlan.LINGUERE)
        r = self.client.post("/api/orders/pos_sale/", self.pos_payload(vendor), format="json")
        self.assertEqual(r.status_code, 201, r.content)

    # Clients, factures
    def test_clients_and_invoices_read_only_on_free_plan(self):
        vendor = self.shop(VendorPlan.DIANKH_BI)
        self.assertPlanLimit(self.client.post("/api/invoicing/clients/", {
            "vendor": str(vendor.id), "name": "Awa", "phone": "770001111"}, format="json"), "clients_page", "LINGUERE")
        self.assertPlanLimit(self.client.post("/api/invoicing/documents/", {
            "vendor": str(vendor.id), **make_invoice_payload()}, format="json"), "invoicing", "LINGUERE")
        self.assertEqual(self.client.get("/api/invoicing/clients/").status_code, 200)
        self.assertEqual(self.client.get("/api/invoicing/documents/").status_code, 200)

    # Dépenses
    def expense(self, vendor):
        return self.client.post("/api/expenses/", {
            "vendor": str(vendor.id), "category": "SUPPLIES", "label": "Emballages", "amount": "12000",
            "date": "2026-09-01", "payment_method": "WAVE"}, format="json")

    def test_expenses_need_dalincor(self):
        vendor = self.shop(VendorPlan.LINGUERE)
        self.assertPlanLimit(self.expense(vendor), "expenses", "DALINCOR")
        self.assertEqual(self.client.get("/api/expenses/").status_code, 200)
        vendor = self.shop(VendorPlan.DALINCOR)
        self.assertEqual(self.expense(vendor).status_code, 201)

    # Emplacements (Lingeer : 1 lieu)
    def test_second_place_refused_shelves_free(self):
        vendor = self.shop(VendorPlan.LINGUERE)
        site = Location.objects.create(vendor=vendor, name="Boutique")
        refused = self.client.post("/api/locations/", {"vendor": str(vendor.id), "name": "Dépôt"}, format="json")
        self.assertPlanLimit(refused, "stock_locations", "DALINCOR")
        self.assertEqual(refused.json()["detail"], "Votre offre Lingeer permet 1 emplacement de stock.")
        r = self.client.post("/api/locations/", {"vendor": str(vendor.id), "name": "Étagère A",
                                                 "parent_pkId": str(site.id)}, format="json")
        self.assertEqual(r.status_code, 201, r.content)

    # Assistant WhatsApp
    def test_assistant_sale_refused_without_pos(self):
        vendor = self.shop(VendorPlan.DIANKH_BI)
        product = make_product(vendor, price="1000")
        args = {"product": product.name, "quantity": 1, "payment_method": "CASH", "price": "1000"}
        self.assertEqual(_tool_register_sale(vendor, args), "La caisse est incluse dans Lingeer.")
        slots = {"product_id": str(product.id), "product_name": product.name, "quantity": 1,
                 "price": "1000", "payment_method": "CASH"}
        self.assertEqual(_commit_register_sale(vendor, slots), "La caisse est incluse dans Lingeer.")
        self.assertFalse(Order.objects.exists())

    def test_assistant_product_refused_at_limit(self):
        vendor = self.shop(VendorPlan.DIANKH_BI, products=30)
        category = make_category()
        args = {"name": "Savon", "category": category.name, "price": "1000"}
        self.assertEqual(_tool_add_product(vendor, args), "Votre offre Jànq-bi permet 30 produits.")
        slots = {"name": "Savon", "category_id": str(category.id), "category_name": category.name,
                 "price": "1000", "description": "Savon", "stock": 0}
        self.assertEqual(_commit_add_product(vendor, slots), "Votre offre Jànq-bi permet 30 produits.")
        self.assertEqual(Product.objects.filter(vendor=vendor).count(), 30)


class RecurringExpensesPlanTests(APITestCase):
    """Relecture finale : sans la fonction Dépenses, le passage quotidien ne
    crée plus de dépense à partir d'un modèle récurrent."""

    def test_recurring_template_paused_without_expenses(self):
        from decimal import Decimal
        from io import StringIO

        from django.core.management import call_command
        from django.utils import timezone

        from catalog.models import Expense, ExpenseCategory, ExpenseRecurrence

        today = timezone.localdate()
        vendor = make_vendor(plan=VendorPlan.LINGUERE)
        template = Expense.objects.create(
            vendor=vendor, category=ExpenseCategory.RENT, label="Loyer", amount=Decimal("50000"), date=today,
            recurrence=ExpenseRecurrence.MONTHLY, next_due_date=today,
        )
        call_command("generate_recurring_expenses", stdout=StringIO())
        self.assertFalse(Expense.objects.filter(generated_from=template).exists())
        template.refresh_from_db()
        self.assertEqual(template.next_due_date, today)
