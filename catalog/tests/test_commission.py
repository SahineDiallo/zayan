"""Diankh Bi — Zayan's 6% per-sale commission.

  * ESCROW  : Wave / cash-on-delivery orders — the % is withheld from the
              vendor's payout at settlement (guaranteed, no dunning).
  * POS     : in-shop sales — the % is recorded OWED and billed to the vendor.
"""

from datetime import timedelta
from decimal import Decimal
from unittest.mock import patch

from django.test import TestCase
from django.utils import timezone

from catalog.models import (
    CommissionEntry, CommissionSource, CommissionStatus, OrderStatus, PaymentStatus,
)
from catalog.services import commission, settlement
from vendors.plans import SubscriptionStatus, VendorPlan
from .factories import make_order, make_product, make_vendor


def _diankh(vendor):
    vendor.plan = VendorPlan.DIANKH_BI
    vendor.commission_rate = Decimal("6")
    vendor.save(update_fields=["plan", "commission_rate"])
    return vendor


class EscrowCommissionTests(TestCase):
    def setUp(self):
        self.vendor = _diankh(make_vendor("Diankh Shop"))
        self.product = make_product(self.vendor, price="10000")

    def test_settlement_withholds_six_percent(self):
        order = make_order(vendors_products=[(self.product, 2)], status=OrderStatus.DELIVERED)
        rows = settlement.build_settlements(order, require_delivered=True)
        self.assertEqual(len(rows), 1)
        row = rows[0]
        self.assertEqual(row.gross_amount, Decimal("20000"))
        self.assertEqual(row.fee_amount, Decimal("1200"))
        self.assertEqual(row.net_amount, Decimal("18800"))

    def test_settlement_records_collected_ledger_row(self):
        order = make_order(vendors_products=[(self.product, 1)], status=OrderStatus.DELIVERED)
        settlement.build_settlements(order, require_delivered=True)
        entry = CommissionEntry.objects.get(order=order, vendor=self.vendor)
        self.assertEqual(entry.source, CommissionSource.ESCROW)
        self.assertEqual(entry.status, CommissionStatus.COLLECTED)
        self.assertEqual(entry.amount, Decimal("600"))
        self.assertIsNotNone(entry.collected_at)

    def test_idempotent_no_duplicate_entry(self):
        order = make_order(vendors_products=[(self.product, 1)], status=OrderStatus.DELIVERED)
        settlement.build_settlements(order, require_delivered=True)
        settlement.build_settlements(order, require_delivered=True)
        self.assertEqual(CommissionEntry.objects.filter(order=order).count(), 1)

    def test_non_commissioned_vendor_untouched(self):
        plain = make_vendor("Plain Shop", wave_number="770000123")
        prod = make_product(plain, price="5000")
        order = make_order(vendors_products=[(prod, 1)], status=OrderStatus.DELIVERED)
        rows = settlement.build_settlements(order, require_delivered=True)
        self.assertEqual(rows[0].fee_amount, Decimal("0"))
        self.assertEqual(rows[0].net_amount, Decimal("5000"))
        self.assertFalse(CommissionEntry.objects.filter(order=order).exists())


class PosCommissionTests(TestCase):
    def setUp(self):
        self.vendor = _diankh(make_vendor("Diankh Caisse"))
        self.product = make_product(self.vendor, price="8000")

    def test_pos_sale_records_owed_entry(self):
        order = make_order(vendors_products=[(self.product, 1)], status=OrderStatus.CONFIRMED)
        entry = commission.record_pos_commission(order)
        self.assertIsNotNone(entry)
        self.assertEqual(entry.source, CommissionSource.POS)
        self.assertEqual(entry.status, CommissionStatus.OWED)
        self.assertEqual(entry.amount, Decimal("480"))

    def test_pos_owed_total_and_mark_collected(self):
        for _ in range(2):
            order = make_order(vendors_products=[(self.product, 1)], status=OrderStatus.CONFIRMED)
            commission.record_pos_commission(order)
        self.assertEqual(commission.owed_total(self.vendor), Decimal("960"))
        n = commission.mark_collected(self.vendor, ref="wave-txn-1")
        self.assertEqual(n, 2)
        self.assertEqual(commission.owed_total(self.vendor), Decimal("0"))
        self.assertEqual(
            CommissionEntry.objects.filter(vendor=self.vendor, status=CommissionStatus.COLLECTED).count(), 2
        )

    def test_pos_zero_rate_vendor_no_entry(self):
        plain = make_vendor("No commission", wave_number="770000444")
        prod = make_product(plain, price="3000")
        order = make_order(vendors_products=[(prod, 1)], status=OrderStatus.CONFIRMED)
        self.assertIsNone(commission.record_pos_commission(order))


class CommissionCheckoutTests(TestCase):
    def setUp(self):
        self.vendor = _diankh(make_vendor("Diankh Pay"))
        self.product = make_product(self.vendor, price="10000")
        for _ in range(2):
            order = make_order(vendors_products=[(self.product, 1)], status=OrderStatus.CONFIRMED)
            commission.record_pos_commission(order)  # 600 each → 1200 owed

    @patch("catalog.services.wave.create_checkout_session")
    def test_create_commission_checkout_snapshots_owed(self, mock_cs):
        mock_cs.return_value = {"id": "cos-comm", "wave_launch_url": "https://pay.wave/x"}
        payment = commission.create_commission_checkout(self.vendor)
        self.assertEqual(payment.amount, 1200)
        self.assertEqual(len(payment.entry_ids), 2)
        self.assertEqual(payment.wave_launch_url, "https://pay.wave/x")

    @patch("catalog.services.commission._sweep")
    @patch("catalog.services.wave.create_checkout_session")
    def test_apply_commission_payment_collects(self, mock_cs, mock_sweep):
        mock_cs.return_value = {"id": "cos-comm", "wave_launch_url": "https://pay.wave/x"}
        payment = commission.create_commission_checkout(self.vendor)
        commission.apply_commission_payment(payment, {"payment_status": "succeeded", "transaction_id": "T1"})
        payment.refresh_from_db()
        self.assertEqual(payment.status, "COMPLETED")
        self.assertEqual(commission.owed_total(self.vendor), Decimal("0"))
        mock_sweep.assert_called_once()

    @patch("catalog.services.wave.create_checkout_session")
    def test_nothing_owed_raises(self, mock_cs):
        commission.mark_collected(self.vendor, ref="cleared")
        with self.assertRaises(ValueError):
            commission.create_commission_checkout(self.vendor)


class DiankhSignupTests(TestCase):
    def test_application_sets_commission_and_past_due(self):
        from vendors.serializers import VendorApplicationSerializer

        ser = VendorApplicationSerializer(data={
            "name": "New Diankh", "plan": VendorPlan.DIANKH_BI,
            "wave_number": "770001122", "whatsapp_number": "770001122",
            "phone": "770001122",
        })
        ser.is_valid(raise_exception=True)
        vendor = ser.save()
        self.assertEqual(vendor.commission_rate, 6)
        self.assertEqual(vendor.subscription_status, SubscriptionStatus.PAST_DUE)
        self.assertIsNone(vendor.trial_ends_at)
        self.assertIsNone(vendor.inscription_paid_at)

    def test_one_time_inscription_payment_activates(self):
        from vendors.models import SubscriptionPayment
        from vendors.services import subscription as sub_svc

        vendor = make_vendor("Diankh Activate")
        vendor.plan = VendorPlan.DIANKH_BI
        vendor.subscription_status = SubscriptionStatus.PAST_DUE
        vendor.save()
        payment = SubscriptionPayment.objects.create(
            vendor=vendor, plan=vendor.plan, billing_period="ONCE", amount=9900,
        )
        sub_svc.apply_subscription_result(
            payment, {"payment_status": "succeeded", "transaction_id": "T9"}, source="test",
        )
        vendor.refresh_from_db()
        self.assertIsNotNone(vendor.inscription_paid_at)
        self.assertEqual(vendor.subscription_status, SubscriptionStatus.ACTIVE)
        self.assertEqual(vendor.commission_rate, 6)
        self.assertIsNone(vendor.paid_until)

    def test_check_subscriptions_skips_diankh_bi(self):
        from django.core.management import call_command
        from io import StringIO

        vendor = make_vendor("Diankh Nightly")
        vendor.plan = VendorPlan.DIANKH_BI
        vendor.subscription_status = SubscriptionStatus.ACTIVE
        vendor.trial_ends_at = timezone.now() - timedelta(days=30)
        vendor.save()
        out = StringIO()
        call_command("check_subscriptions", stdout=out)
        vendor.refresh_from_db()
        self.assertEqual(vendor.subscription_status, SubscriptionStatus.ACTIVE)
