"""Cash-on-delivery orders: payment_status and delivery status are two
independent tracks everywhere EXCEPT here — for COD specifically, the
courier collects cash at hand-off, so the moment the whole order reaches
DELIVERED, payment_status auto-flips to PAID too (Order.
sync_status_from_items). Online methods (Wave, Orange Money) are never
auto-flipped — they're paid independently, often before delivery even
starts."""
from unittest.mock import patch

from django.test import TestCase

from catalog.models import DeliveryStatus, OrderStatus, PaymentMethod, PaymentStatus
from catalog.services import delivery as delivery_svc
from .factories import make_driver, make_order, make_product, make_vendor


class CodAutoPaidTests(TestCase):
    def setUp(self):
        self.vendor = make_vendor(wave_number="770001122")
        self.product = make_product(self.vendor, price="4000")
        self.driver = make_driver(self.vendor, name="Modou")

    def _deliver(self, order):
        d = delivery_svc.ensure_deliveries(order)[0]
        d = delivery_svc.assign_driver(d, self.driver)
        d = delivery_svc.set_status(d, DeliveryStatus.PICKED_UP)
        d = delivery_svc.set_status(d, DeliveryStatus.OUT_FOR_DELIVERY)
        with self.captureOnCommitCallbacks(execute=True):
            d = delivery_svc.set_status(d, DeliveryStatus.DELIVERED, recipient_name="Client")
        return d

    def test_cod_order_auto_marks_paid_on_delivery(self):
        order = make_order(
            vendors_products=[(self.product, 1)], status=OrderStatus.CONFIRMED,
            payment_method=PaymentMethod.CASH, payment_status=PaymentStatus.PENDING,
        )
        self._deliver(order)
        order.refresh_from_db()
        self.assertEqual(order.status, OrderStatus.DELIVERED)
        self.assertEqual(order.payment_status, PaymentStatus.PAID)
        self.assertIsNotNone(order.paid_at)

    @patch("catalog.services.wave.create_payout")
    def test_wave_order_is_not_auto_marked_by_delivery(self, mock_payout):
        """Wave is already PAID independently (at checkout) — delivery must
        never touch payment_status for an online method either way."""
        mock_payout.return_value = {"id": "pt-1", "status": "succeeded"}
        order = make_order(
            vendors_products=[(self.product, 1)], status=OrderStatus.CONFIRMED,
            payment_method=PaymentMethod.WAVE, payment_status=PaymentStatus.PAID,
        )
        paid_at_before = order.paid_at
        self._deliver(order)
        order.refresh_from_db()
        self.assertEqual(order.status, OrderStatus.DELIVERED)
        self.assertEqual(order.payment_status, PaymentStatus.PAID)
        self.assertEqual(order.paid_at, paid_at_before)  # untouched, not re-stamped

    def test_cod_order_not_yet_delivered_stays_pending_payment(self):
        order = make_order(
            vendors_products=[(self.product, 1)], status=OrderStatus.CONFIRMED,
            payment_method=PaymentMethod.CASH, payment_status=PaymentStatus.PENDING,
        )
        d = delivery_svc.ensure_deliveries(order)[0]
        delivery_svc.assign_driver(d, self.driver)
        delivery_svc.set_status(d, DeliveryStatus.PICKED_UP)
        order.refresh_from_db()
        self.assertEqual(order.payment_status, PaymentStatus.PENDING)

    def test_already_paid_cod_order_is_not_double_stamped(self):
        """An edge case (e.g. staff manually marked it paid early) — the
        auto-flip must not clobber an existing paid_at with a new timestamp."""
        order = make_order(
            vendors_products=[(self.product, 1)], status=OrderStatus.CONFIRMED,
            payment_method=PaymentMethod.CASH, payment_status=PaymentStatus.PAID,
        )
        paid_at_before = order.paid_at
        self._deliver(order)
        order.refresh_from_db()
        self.assertEqual(order.paid_at, paid_at_before)
