"""Une commande qui a une livraison n'avance que par sa livraison : la page
Commandes ne peut plus mettre ses articles En cours, Expédiée ou Livrée."""
from rest_framework.test import APITestCase

from catalog.models import Delivery, DeliveryStatus, OrderStatus
from catalog.services import delivery as delivery_svc

from .factories import make_order, make_product, make_vendor, make_vendor_owner


class ItemStatusGuardTests(APITestCase):
    def setUp(self):
        self.vendor = make_vendor("Boutique A")
        self.owner = make_vendor_owner(self.vendor)
        self.product = make_product(self.vendor, price="4000")
        self.order = make_order(vendors_products=[(self.product, 1)])
        delivery_svc.ensure_deliveries(self.order)
        self.item = self.order.items.get()
        self.client.force_authenticate(self.owner)

    def patch(self, status):
        return self.client.patch(f"/api/order-items/{self.item.pk}/", {"status": status}, format="json")

    def test_shipping_an_item_directly_is_refused(self):
        r = self.patch(OrderStatus.SHIPPED)
        self.assertEqual(r.status_code, 400, r.content)
        self.assertIn("page Livraisons", r.content.decode())
        self.item.refresh_from_db()
        self.assertEqual(self.item.status, OrderStatus.CONFIRMED)

    def test_bulk_delivered_is_refused(self):
        r = self.client.post("/api/order-items/bulk/", {
            "status": OrderStatus.DELIVERED, "order_ids": [str(self.order.pk)],
        }, format="json")
        self.assertEqual(r.status_code, 400, r.content)
        self.item.refresh_from_db()
        self.assertEqual(self.item.status, OrderStatus.CONFIRMED)

    def test_cancelling_is_still_allowed_and_cancels_the_delivery(self):
        r = self.patch(OrderStatus.CANCELLED)
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(Delivery.objects.get(order=self.order).status, DeliveryStatus.CANCELLED)

    def test_order_without_delivery_keeps_manual_statuses(self):
        Delivery.objects.filter(order=self.order).delete()
        r = self.patch(OrderStatus.SHIPPED)
        self.assertEqual(r.status_code, 200, r.content)
