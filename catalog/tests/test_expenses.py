"""Expense ledger: the API (permission-gated, vendor-scoped) and the
generate_recurring_expenses cron command that turns a recurring template
into that period's actual dated spend."""
from decimal import Decimal
from io import StringIO

from django.core.management import call_command
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APITestCase

from catalog.models import Expense, ExpenseCategory, ExpenseRecurrence
from vendors.access import VendorPermission
from vendors.models import VendorStaff, VendorStaffRole
from .factories import make_user, make_vendor, make_vendor_owner


class ExpenseAPITests(APITestCase):
    def setUp(self):
        self.vendor = make_vendor()
        self.owner = make_vendor_owner(self.vendor)
        self.client.force_authenticate(self.owner)

    def test_owner_can_create_expense(self):
        r = self.client.post("/api/expenses/", {
            "vendor": str(self.vendor.id), "category": ExpenseCategory.RENT,
            "label": "Loyer boutique", "amount": "50000", "date": "2026-09-01",
        }, format="json")
        self.assertEqual(r.status_code, 201, r.content)
        self.assertEqual(Expense.objects.filter(vendor=self.vendor).count(), 1)

    def test_staff_without_permission_cannot_create_expense(self):
        staff_user = make_user()
        VendorStaff.objects.create(
            vendor=self.vendor, user=staff_user, role=VendorStaffRole.STAFF,
            can_manage_expenses=False,
        )
        self.client.force_authenticate(staff_user)
        r = self.client.post("/api/expenses/", {
            "vendor": str(self.vendor.id), "category": ExpenseCategory.RENT,
            "label": "Loyer", "amount": "50000", "date": "2026-09-01",
        }, format="json")
        self.assertEqual(r.status_code, 403)

    def test_staff_with_permission_can_create_expense(self):
        staff_user = make_user()
        VendorStaff.objects.create(
            vendor=self.vendor, user=staff_user, role=VendorStaffRole.STAFF,
            can_manage_expenses=True,
        )
        self.client.force_authenticate(staff_user)
        r = self.client.post("/api/expenses/", {
            "vendor": str(self.vendor.id), "category": ExpenseCategory.SUPPLIES,
            "label": "Emballages", "amount": "12000", "date": "2026-09-01",
        }, format="json")
        self.assertEqual(r.status_code, 201, r.content)

    def test_recurring_expense_requires_next_due_date(self):
        r = self.client.post("/api/expenses/", {
            "vendor": str(self.vendor.id), "category": ExpenseCategory.RENT,
            "label": "Loyer", "amount": "50000", "date": "2026-09-01",
            "recurrence": ExpenseRecurrence.MONTHLY,
        }, format="json")
        self.assertEqual(r.status_code, 400)
        self.assertIn("next_due_date", r.data)

    def test_vendor_cannot_see_another_vendors_expenses(self):
        other_vendor = make_vendor()
        Expense.objects.create(
            vendor=other_vendor, category=ExpenseCategory.RENT, label="Loyer autre",
            amount=Decimal("30000"), date="2026-09-01",
        )
        Expense.objects.create(
            vendor=self.vendor, category=ExpenseCategory.RENT, label="Loyer moi",
            amount=Decimal("40000"), date="2026-09-01",
        )
        r = self.client.get(f"/api/expenses/?vendor={self.vendor.id}")
        self.assertEqual(r.status_code, 200)
        labels = [e["label"] for e in r.data["results"]] if isinstance(r.data, dict) and "results" in r.data else [e["label"] for e in r.data]
        self.assertEqual(labels, ["Loyer moi"])

    def test_summary_totals_current_month_only(self):
        today = timezone.localdate()
        Expense.objects.create(
            vendor=self.vendor, category=ExpenseCategory.RENT, label="Ce mois",
            amount=Decimal("50000"), date=today,
        )
        last_month = today.replace(day=1) - timezone.timedelta(days=1)
        Expense.objects.create(
            vendor=self.vendor, category=ExpenseCategory.WATER, label="Mois dernier",
            amount=Decimal("9000"), date=last_month,
        )
        r = self.client.get(f"/api/expenses/summary/?vendor={self.vendor.id}")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(float(r.data["month_total"]), 50000.0)

    def test_summary_excludes_recurring_templates_from_total(self):
        """A recurrence != NONE row is a template, not a real spend — only
        the generated NONE rows should count toward the month total. (This
        row is created directly via the ORM, bypassing perform_create's
        immediate-generation step, to isolate the summary query itself.)"""
        today = timezone.localdate()
        Expense.objects.create(
            vendor=self.vendor, category=ExpenseCategory.RENT, label="Modèle loyer",
            amount=Decimal("50000"), date=today,
            recurrence=ExpenseRecurrence.MONTHLY, next_due_date=today,
        )
        r = self.client.get(f"/api/expenses/summary/?vendor={self.vendor.id}")
        self.assertEqual(float(r.data["month_total"]), 0.0)
        self.assertEqual(r.data["recurring_count"], 1)

    def test_creating_recurring_expense_due_today_generates_first_occurrence_immediately(self):
        """Real UX bug found via live testing: a vendor adding a recurring
        expense due today saw it missing from the month total until cron
        next ran, which looked broken. perform_create must generate the
        first occurrence right away when it's already due."""
        today = timezone.localdate()
        r = self.client.post("/api/expenses/", {
            "vendor": str(self.vendor.id), "category": ExpenseCategory.RENT,
            "label": "Loyer mensuel", "amount": "20000", "date": str(today),
            "recurrence": ExpenseRecurrence.MONTHLY, "next_due_date": str(today),
        }, format="json")
        self.assertEqual(r.status_code, 201, r.content)

        template = Expense.objects.get(pk=r.data["pkId"])
        self.assertNotEqual(template.next_due_date, today)  # advanced past today

        occurrence = Expense.objects.filter(generated_from=template).first()
        self.assertIsNotNone(occurrence)
        self.assertEqual(occurrence.recurrence, ExpenseRecurrence.NONE)
        self.assertEqual(occurrence.date, today)

        summary = self.client.get(f"/api/expenses/summary/?vendor={self.vendor.id}")
        self.assertEqual(float(summary.data["month_total"]), 20000.0)

    def test_creating_recurring_expense_due_in_future_does_not_generate_yet(self):
        future = timezone.localdate() + timezone.timedelta(days=10)
        r = self.client.post("/api/expenses/", {
            "vendor": str(self.vendor.id), "category": ExpenseCategory.RENT,
            "label": "Loyer futur", "amount": "20000", "date": str(future),
            "recurrence": ExpenseRecurrence.MONTHLY, "next_due_date": str(future),
        }, format="json")
        self.assertEqual(r.status_code, 201, r.content)
        template = Expense.objects.get(pk=r.data["pkId"])
        self.assertEqual(template.next_due_date, future)  # untouched, not yet due
        self.assertEqual(Expense.objects.filter(generated_from=template).count(), 0)


class SalaryTests(APITestCase):
    def setUp(self):
        self.vendor = make_vendor()
        self.owner = make_vendor_owner(self.vendor)
        self.client.force_authenticate(self.owner)
        staff_user = make_user()
        self.staff = VendorStaff.objects.create(
            vendor=self.vendor, user=staff_user, role=VendorStaffRole.STAFF,
            can_manage_expenses=True, monthly_salary=Decimal("100000"),
        )

    def test_salaries_lists_staff_with_monthly_salary_as_due(self):
        r = self.client.get(f"/api/expenses/salaries/?vendor={self.vendor.id}")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(len(r.data["rows"]), 1)
        row = r.data["rows"][0]
        self.assertEqual(row["staff_id"], self.staff.id)
        self.assertFalse(row["paid_this_month"])
        self.assertEqual(float(r.data["expected_total"]), 100000.0)
        self.assertEqual(float(r.data["due_total"]), 100000.0)

    def test_staff_without_monthly_salary_is_excluded(self):
        VendorStaff.objects.create(
            vendor=self.vendor, user=make_user(), role=VendorStaffRole.STAFF,
        )
        r = self.client.get(f"/api/expenses/salaries/?vendor={self.vendor.id}")
        self.assertEqual(len(r.data["rows"]), 1)

    def test_pay_salary_creates_expense_and_marks_paid(self):
        r = self.client.post("/api/expenses/pay_salary/", {
            "vendor": str(self.vendor.id), "staff_id": self.staff.id,
        }, format="json")
        self.assertEqual(r.status_code, 201, r.content)
        expense = Expense.objects.get(staff_member=self.staff)
        self.assertEqual(expense.category, ExpenseCategory.SALARY)
        self.assertEqual(expense.amount, Decimal("100000"))

        summary = self.client.get(f"/api/expenses/salaries/?vendor={self.vendor.id}")
        row = summary.data["rows"][0]
        self.assertTrue(row["paid_this_month"])
        self.assertEqual(float(summary.data["paid_total"]), 100000.0)
        self.assertEqual(float(summary.data["due_total"]), 0.0)

    def test_pay_salary_twice_in_same_month_is_rejected(self):
        self.client.post("/api/expenses/pay_salary/", {
            "vendor": str(self.vendor.id), "staff_id": self.staff.id,
        }, format="json")
        r = self.client.post("/api/expenses/pay_salary/", {
            "vendor": str(self.vendor.id), "staff_id": self.staff.id,
        }, format="json")
        self.assertEqual(r.status_code, 400)
        self.assertEqual(Expense.objects.filter(staff_member=self.staff).count(), 1)

    def test_pay_salary_without_monthly_salary_set_is_rejected(self):
        other = VendorStaff.objects.create(vendor=self.vendor, user=make_user(), role=VendorStaffRole.STAFF)
        r = self.client.post("/api/expenses/pay_salary/", {
            "vendor": str(self.vendor.id), "staff_id": other.id,
        }, format="json")
        self.assertEqual(r.status_code, 400)

    def test_staff_without_expenses_permission_cannot_pay_salary(self):
        staff_user = make_user()
        VendorStaff.objects.create(
            vendor=self.vendor, user=staff_user, role=VendorStaffRole.STAFF,
            can_manage_expenses=False,
        )
        self.client.force_authenticate(staff_user)
        r = self.client.post("/api/expenses/pay_salary/", {
            "vendor": str(self.vendor.id), "staff_id": self.staff.id,
        }, format="json")
        self.assertEqual(r.status_code, 403)


class GenerateRecurringExpensesTests(TestCase):
    def setUp(self):
        self.vendor = make_vendor()

    def _run(self, dry=False):
        out = StringIO()
        call_command("generate_recurring_expenses", dry_run=dry, stdout=out)
        return out.getvalue()

    def test_due_monthly_template_generates_dated_expense(self):
        today = timezone.localdate()
        template = Expense.objects.create(
            vendor=self.vendor, category=ExpenseCategory.RENT, label="Loyer",
            amount=Decimal("50000"), date=today,
            recurrence=ExpenseRecurrence.MONTHLY, next_due_date=today,
        )
        self._run()

        generated = Expense.objects.filter(generated_from=template).first()
        self.assertIsNotNone(generated)
        self.assertEqual(generated.recurrence, ExpenseRecurrence.NONE)
        self.assertEqual(generated.amount, Decimal("50000"))
        self.assertEqual(generated.date, today)

        template.refresh_from_db()
        expected_month = today.month + 1 if today.month < 12 else 1
        self.assertEqual(template.next_due_date.month, expected_month)

    def test_not_yet_due_template_is_skipped(self):
        future = timezone.localdate() + timezone.timedelta(days=10)
        Expense.objects.create(
            vendor=self.vendor, category=ExpenseCategory.RENT, label="Loyer",
            amount=Decimal("50000"), date=future,
            recurrence=ExpenseRecurrence.MONTHLY, next_due_date=future,
        )
        self._run()
        self.assertEqual(Expense.objects.count(), 1)  # only the template itself

    def test_inactive_template_is_skipped(self):
        today = timezone.localdate()
        Expense.objects.create(
            vendor=self.vendor, category=ExpenseCategory.RENT, label="Loyer",
            amount=Decimal("50000"), date=today,
            recurrence=ExpenseRecurrence.MONTHLY, next_due_date=today, is_active=False,
        )
        self._run()
        self.assertEqual(Expense.objects.count(), 1)

    def test_dry_run_does_not_create_or_advance(self):
        today = timezone.localdate()
        template = Expense.objects.create(
            vendor=self.vendor, category=ExpenseCategory.RENT, label="Loyer",
            amount=Decimal("50000"), date=today,
            recurrence=ExpenseRecurrence.MONTHLY, next_due_date=today,
        )
        self._run(dry=True)
        self.assertEqual(Expense.objects.count(), 1)
        template.refresh_from_db()
        self.assertEqual(template.next_due_date, today)

    def test_weekly_recurrence_advances_by_seven_days(self):
        today = timezone.localdate()
        template = Expense.objects.create(
            vendor=self.vendor, category=ExpenseCategory.TRANSPORT, label="Essence",
            amount=Decimal("5000"), date=today,
            recurrence=ExpenseRecurrence.WEEKLY, next_due_date=today,
        )
        self._run()
        template.refresh_from_db()
        self.assertEqual(template.next_due_date, today + timezone.timedelta(days=7))

    def test_one_off_expense_is_never_touched(self):
        Expense.objects.create(
            vendor=self.vendor, category=ExpenseCategory.SUPPLIES, label="Achat ponctuel",
            amount=Decimal("8000"), date=timezone.localdate(),
        )
        self._run()
        self.assertEqual(Expense.objects.count(), 1)
