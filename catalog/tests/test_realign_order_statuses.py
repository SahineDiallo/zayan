"""Commande realign_order_statuses : remet d'accord articles et livraison
dans les commandes faites avant que la livraison pilote les articles."""
from io import StringIO

from django.core.management import call_command
from django.test import TestCase

from catalog.models import Delivery, DeliveryStatus, OrderStatus
from catalog.services import delivery as delivery_svc

from .factories import make_order, make_product, make_vendor


class RealignOrderStatusesTests(TestCase):
    def setUp(self):
        self.vendor = make_vendor("Boutique A")
        self.order = make_order(vendors_products=[(make_product(self.vendor), 1)])
        delivery_svc.ensure_deliveries(self.order)
        self.delivery = Delivery.objects.get(order=self.order)

    def set_state(self, delivery_status, item_status):
        Delivery.objects.filter(pk=self.delivery.pk).update(status=delivery_status)
        self.order.items.update(status=item_status)

    def run_command(self, *args):
        out = StringIO()
        call_command("realign_order_statuses", *args, stdout=out)
        self.delivery.refresh_from_db()
        return out.getvalue()

    def item_status(self):
        return self.order.items.get().status

    def test_dry_run_lists_the_gap_without_changing_anything(self):
        self.set_state(DeliveryStatus.PREPARING, OrderStatus.CONFIRMED)
        out = self.run_command("--dry-run")
        self.assertIn(self.order.order_number, out)
        self.assertEqual(self.item_status(), OrderStatus.CONFIRMED)

    def test_items_follow_a_delivery_that_has_started(self):
        self.set_state(DeliveryStatus.PREPARING, OrderStatus.CONFIRMED)
        self.run_command()
        self.assertEqual(self.item_status(), OrderStatus.PROCESSING)

    def test_items_marked_delivered_by_hand_close_the_delivery(self):
        self.set_state(DeliveryStatus.UNASSIGNED, OrderStatus.DELIVERED)
        self.run_command()
        self.assertEqual(self.delivery.status, DeliveryStatus.DELIVERED)
        self.assertIsNotNone(self.delivery.delivered_at)
        self.assertEqual(self.item_status(), OrderStatus.DELIVERED)

    def test_other_gaps_are_only_listed(self):
        self.set_state(DeliveryStatus.UNASSIGNED, OrderStatus.SHIPPED)
        out = self.run_command()
        self.assertIn("à vérifier", out)
        self.assertEqual(self.delivery.status, DeliveryStatus.UNASSIGNED)
        self.assertEqual(self.item_status(), OrderStatus.SHIPPED)
