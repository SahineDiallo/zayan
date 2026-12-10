"""Comptabilité des livreurs : paie due selon le mode, paie versée, argent
encaissé à la porte et remis à la boutique, droits d'accès."""
from datetime import date, datetime, time
from decimal import Decimal
from zoneinfo import ZoneInfo

from rest_framework.test import APITestCase

from catalog.models import Delivery, DeliveryStatus, Expense, ExpenseCategory, PaymentMethod, PaymentStatus
from catalog.services import delivery as delivery_svc
from catalog.services import driver_access, driver_accounts
from vendors.models import VendorStaff, VendorStaffRole

from .factories import make_driver, make_order, make_product, make_user, make_vendor, make_vendor_owner

DAKAR = ZoneInfo("Africa/Dakar")
START, END = date(2026, 12, 1), date(2026, 12, 10)


def at(d, hour=12):
    return datetime.combine(d, time(hour), tzinfo=DAKAR)


class AccountsBase(APITestCase):
    def setUp(self):
        self.vendor = make_vendor("Boutique A")
        self.owner = make_vendor_owner(self.vendor)
        self.driver = make_driver(self.vendor, name="Modou", phone="771234567")
        self.product = make_product(self.vendor, price="1000")

    def delivery(self, *, on=date(2026, 12, 3), status=DeliveryStatus.DELIVERED, cod="1000",
                 collected=True, method=PaymentMethod.WAVE, qty=1, driver=None):
        paid = PaymentStatus.PAID if method == PaymentMethod.WAVE else PaymentStatus.PENDING
        order = make_order(vendors_products=[(self.product, qty)], payment_method=method,
                           payment_status=paid, shipping_cost=cod)
        delivery_svc.ensure_deliveries(order)
        d = Delivery.objects.get(order=order, vendor=self.vendor)
        done = status == DeliveryStatus.DELIVERED
        Delivery.objects.filter(pk=d.pk).update(
            driver=driver or self.driver, status=status, cod_amount=Decimal(cod),
            cod_collected=collected and done, delivered_at=at(on) if done else None,
            failed_at=at(on) if status == DeliveryStatus.FAILED else None,
        )
        d.refresh_from_db()
        return d

    def pay(self, amount, on=date(2026, 12, 5), driver=None):
        return Expense.objects.create(
            vendor=self.vendor, category=ExpenseCategory.DRIVERS, driver=driver or self.driver,
            label="Paie", amount=Decimal(amount), date=on,
        )

    def set_pay(self, mode, rate):
        self.driver.pay_mode, self.driver.pay_rate = mode, Decimal(rate)
        self.driver.save()


class PayDueTests(AccountsBase):
    def test_daily_pay_counts_days_with_a_delivered_delivery(self):
        self.set_pay("DAILY", "3000")
        self.delivery(on=date(2026, 12, 2))
        self.delivery(on=date(2026, 12, 2))
        self.delivery(on=date(2026, 12, 4))
        self.delivery(on=date(2026, 12, 6), status=DeliveryStatus.FAILED)
        self.delivery(on=date(2026, 11, 30))
        s = driver_accounts.statement(self.driver, START, END)
        self.assertEqual((s["worked_days"], s["pay_due"]), (2, Decimal("6000")))

    def test_monthly_pay_counts_each_calendar_month_of_the_period(self):
        self.set_pay("MONTHLY", "50000")
        due = driver_accounts.pay_due(self.driver, date(2026, 11, 15), date(2026, 12, 10))
        self.assertEqual(due, Decimal("100000"))

    def test_per_delivery_pay_counts_delivered_only(self):
        self.set_pay("PER_DELIVERY", "500")
        for _ in range(3):
            self.delivery()
        self.delivery(status=DeliveryStatus.FAILED)
        self.assertEqual(driver_accounts.pay_due(self.driver, START, END), Decimal("1500"))

    def test_untracked_pay_owes_nothing(self):
        self.delivery()
        self.assertEqual(driver_accounts.pay_due(self.driver, START, END), Decimal("0"))

    def test_paid_counts_driver_expenses_dated_in_the_period(self):
        self.set_pay("PER_DELIVERY", "500")
        for _ in range(6):
            self.delivery()
        self.pay("2000")
        self.pay("700", on=date(2026, 11, 28))
        s = driver_accounts.statement(self.driver, START, END)
        self.assertEqual((s["pay_due"], s["pay_paid"], s["pay_remaining"]),
                         (Decimal("3000"), Decimal("2000"), Decimal("1000")))


class CashTests(AccountsBase):
    def test_online_order_collects_the_delivery_fee_only(self):
        d = self.delivery(cod="1000", method=PaymentMethod.WAVE, qty=2)
        self.assertEqual(driver_accounts.cash_collected(d), Decimal("1000"))

    def test_cash_order_collects_the_products_and_the_fee(self):
        d = self.delivery(cod="1000", method=PaymentMethod.CASH, qty=2)
        self.assertEqual(driver_accounts.cash_collected(d), Decimal("3000"))

    def test_failed_delivery_collects_nothing(self):
        d = self.delivery(status=DeliveryStatus.FAILED, method=PaymentMethod.CASH)
        self.assertEqual(driver_accounts.cash_collected(d), Decimal("0"))

    def test_remitted_cash_is_no_longer_owed(self):
        first = self.delivery(cod="1000")
        self.delivery(cod="1500")
        self.delivery(cod="800", on=date(2026, 11, 20))
        self.client.force_authenticate(self.owner)
        r = self.client.post("/api/delivery/deliveries/remit/",
                             {"delivery_ids": [first.pk], "remitted": True}, format="json")
        self.assertEqual(r.status_code, 200, r.content)
        first.refresh_from_db()
        self.assertEqual(first.cod_remitted_by, self.owner)
        s = driver_accounts.statement(self.driver, START, END)
        self.assertEqual((s["cash_collected"], s["cash_remitted"], s["cash_to_remit"], s["cash_to_remit_total"]),
                         (Decimal("2500"), Decimal("1000"), Decimal("1500"), Decimal("2300")))


class ApiTests(AccountsBase):
    def test_pay_creates_a_driver_expense(self):
        self.client.force_authenticate(self.owner)
        r = self.client.post(f"/api/delivery/drivers/{self.driver.pk}/payer/", {
            "amount": "15000", "date": "2026-12-10", "payment_method": "WAVE",
            "start": "2026-12-01", "end": "2026-12-10",
        }, format="json")
        self.assertEqual(r.status_code, 201, r.content)
        e = Expense.objects.get()
        self.assertEqual(
            (e.category, e.driver, e.amount, e.date, e.payment_method, e.label),
            (ExpenseCategory.DRIVERS, self.driver, Decimal("15000"), date(2026, 12, 10), "WAVE",
             "Paie Modou, du 01/12/2026 au 10/12/2026"),
        )

    def test_statement_requires_the_expenses_right(self):
        clerk = make_user()
        VendorStaff.objects.create(vendor=self.vendor, user=clerk, role=VendorStaffRole.STAFF,
                                   can_manage_orders=True, can_manage_expenses=False)
        self.client.force_authenticate(clerk)
        r = self.client.get(f"/api/delivery/drivers/{self.driver.pk}/releve/?start=2026-12-01&end=2026-12-10")
        self.assertEqual(r.status_code, 403)

    def test_statement_rejects_an_inverted_period(self):
        self.client.force_authenticate(self.owner)
        r = self.client.get(f"/api/delivery/drivers/{self.driver.pk}/releve/?start=2026-12-10&end=2026-12-01")
        self.assertEqual(r.status_code, 400)

    def test_accounts_total_fees_driver_costs_and_result(self):
        other = make_driver(self.vendor, name="Awa", phone="772223344")
        self.delivery(cod="1000")
        self.delivery(cod="1500", driver=other)
        self.pay("1200")
        self.client.force_authenticate(self.owner)
        r = self.client.get(f"/api/delivery/comptes/?vendor={self.vendor.pk}&start=2026-12-01&end=2026-12-10")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual((r.data["fees"], r.data["drivers_cost"], r.data["result"]), ("2500", "1200", "1300"))
        self.assertEqual({row["name"] for row in r.data["drivers"]}, {"Modou", "Awa"})

    def test_driver_sees_only_their_own_statement(self):
        driver_access.grant_access(self.driver)
        self.driver.refresh_from_db()
        self.delivery(cod="1000")
        stranger = make_driver(make_vendor("Boutique B"), name="Ibou", phone="775556677")
        self.client.force_authenticate(self.driver.user)
        r = self.client.get("/api/livreur/releve/?start=2026-12-01&end=2026-12-10")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual([s["driver"]["id"] for s in r.data], [str(self.driver.pk)])
