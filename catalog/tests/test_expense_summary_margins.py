"""Expense.payment_method and the enriched /expenses/summary/ response
(fixed/variable split, net margin vs gross revenue) — added to power the
Dépenses & Charges d'exploitation redesign's KPI cards."""
from decimal import Decimal

from django.utils import timezone
from rest_framework.test import APITestCase

from catalog.models import (
    Expense, ExpenseCategory, ExpensePaymentMethod, OrderStatus, PaymentMethod, PaymentStatus,
)
from catalog.tests.factories import make_order, make_product, make_vendor, make_vendor_owner


class ExpensePaymentMethodTests(APITestCase):
    def setUp(self):
        self.vendor = make_vendor()
        self.owner = make_vendor_owner(self.vendor)
        self.client.force_authenticate(self.owner)

    def test_create_expense_with_payment_method(self):
        r = self.client.post("/api/expenses/", {
            "vendor": str(self.vendor.id), "category": ExpenseCategory.SUPPLIES,
            "label": "Emballages", "amount": "12000", "date": "2026-09-01",
            "payment_method": ExpensePaymentMethod.WAVE,
        }, format="json")
        self.assertEqual(r.status_code, 201, r.content)
        self.assertEqual(r.data["payment_method"], "WAVE")

    def test_payment_method_defaults_to_blank(self):
        r = self.client.post("/api/expenses/", {
            "vendor": str(self.vendor.id), "category": ExpenseCategory.OTHER,
            "label": "Divers", "amount": "5000", "date": "2026-09-01",
        }, format="json")
        self.assertEqual(r.status_code, 201, r.content)
        self.assertEqual(r.data["payment_method"], "")

    def test_can_update_payment_method(self):
        expense = Expense.objects.create(
            vendor=self.vendor, category=ExpenseCategory.RENT, label="Loyer",
            amount=Decimal("100000"), date=timezone.localdate(),
        )
        r = self.client.patch(f"/api/expenses/{expense.id}/", {
            "payment_method": ExpensePaymentMethod.TRANSFER,
        }, format="json")
        self.assertEqual(r.status_code, 200, r.content)
        expense.refresh_from_db()
        self.assertEqual(expense.payment_method, ExpensePaymentMethod.TRANSFER)


class ExpenseSummaryMarginsTests(APITestCase):
    def setUp(self):
        self.vendor = make_vendor()
        self.owner = make_vendor_owner(self.vendor)
        self.client.force_authenticate(self.owner)
        self.today = timezone.localdate()

    def _summary(self):
        r = self.client.get(f"/api/expenses/summary/?vendor={self.vendor.id}")
        self.assertEqual(r.status_code, 200, r.content)
        return r.data

    def test_fixed_and_variable_split(self):
        Expense.objects.create(
            vendor=self.vendor, category=ExpenseCategory.RENT, label="Loyer",
            amount=Decimal("200000"), date=self.today,
        )
        Expense.objects.create(
            vendor=self.vendor, category=ExpenseCategory.SALARY, label="Salaire",
            amount=Decimal("100000"), date=self.today,
        )
        Expense.objects.create(
            vendor=self.vendor, category=ExpenseCategory.SUPPLIES, label="Fournitures",
            amount=Decimal("30000"), date=self.today,
        )
        Expense.objects.create(
            vendor=self.vendor, category=ExpenseCategory.TRANSPORT, label="Transport",
            amount=Decimal("20000"), date=self.today,
        )
        data = self._summary()
        self.assertEqual(float(data["month_total"]), 350000.0)
        self.assertEqual(float(data["fixed_total"]), 300000.0)  # RENT + SALARY
        self.assertEqual(float(data["variable_total"]), 50000.0)  # SUPPLIES + TRANSPORT

    def test_other_category_counts_as_variable(self):
        Expense.objects.create(
            vendor=self.vendor, category=ExpenseCategory.OTHER, label="Divers",
            amount=Decimal("15000"), date=self.today,
        )
        data = self._summary()
        self.assertEqual(float(data["fixed_total"]), 0.0)
        self.assertEqual(float(data["variable_total"]), 15000.0)

    def test_net_margin_is_null_pct_when_no_revenue(self):
        Expense.objects.create(
            vendor=self.vendor, category=ExpenseCategory.RENT, label="Loyer",
            amount=Decimal("50000"), date=self.today,
        )
        data = self._summary()
        self.assertEqual(float(data["gross_revenue"]), 0.0)
        self.assertIsNone(data["net_margin_pct"])
        # Amount is still meaningful even without a percentage (negative here).
        self.assertEqual(float(data["net_margin_amount"]), -50000.0)

    def test_net_margin_computed_against_this_months_gross_revenue(self):
        product = make_product(self.vendor, price="10000")
        make_order(
            vendors_products=[(product, 3)],
            payment_method=PaymentMethod.CASH, payment_status=PaymentStatus.PAID,
            status=OrderStatus.CONFIRMED,
        )
        # Revenue = 30 000 FCFA this month.
        Expense.objects.create(
            vendor=self.vendor, category=ExpenseCategory.RENT, label="Loyer",
            amount=Decimal("10000"), date=self.today,
        )
        data = self._summary()
        self.assertEqual(float(data["gross_revenue"]), 30000.0)
        self.assertEqual(float(data["net_margin_amount"]), 20000.0)  # 30000 - 10000
        self.assertAlmostEqual(float(data["net_margin_pct"]), 66.7, places=1)

    def test_net_margin_excludes_other_vendors_revenue(self):
        other_vendor = make_vendor()
        other_product = make_product(other_vendor, price="99999")
        make_order(
            vendors_products=[(other_product, 1)],
            payment_method=PaymentMethod.CASH, payment_status=PaymentStatus.PAID,
            status=OrderStatus.CONFIRMED,
        )
        data = self._summary()
        self.assertEqual(float(data["gross_revenue"]), 0.0)

    def test_pending_wave_revenue_excluded_from_gross_revenue(self):
        """Same 'committed sale' rule as sales_summary — an unpaid Wave order
        is not real revenue and must not inflate the margin calculation."""
        product = make_product(self.vendor, price="10000")
        make_order(
            vendors_products=[(product, 1)],
            payment_method=PaymentMethod.WAVE, payment_status=PaymentStatus.PENDING,
            status=OrderStatus.PENDING,
        )
        data = self._summary()
        self.assertEqual(float(data["gross_revenue"]), 0.0)
