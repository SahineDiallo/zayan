"""Pastilles « à traiter » du tableau de bord : un nombre par rubrique,
limité aux droits de l'employé."""
from rest_framework.test import APITestCase

from catalog.models import Delivery, DeliveryStatus, OrderChannel, OrderStatus, PaymentMethod, PaymentStatus
from catalog.services import delivery as delivery_svc
from catalog.tests.factories import make_order, make_product, make_user, make_vendor, make_vendor_owner
from vendors.models import VendorStaff, VendorStaffRole

URL = "/api/vendors/a-traiter/"


class ToProcessTests(APITestCase):
    def setUp(self):
        self.vendor = make_vendor("Boutique A")
        self.owner = make_vendor_owner(self.vendor)
        self.product = make_product(self.vendor, stock=50)

    def counts(self, user=None):
        self.client.force_authenticate(user or self.owner)
        r = self.client.get(f"{URL}?vendor={self.vendor.pk}")
        self.assertEqual(r.status_code, 200, r.content)
        return r.data

    def order(self, product=None, **kw):
        return make_order(vendors_products=[(product or self.product, 1)], **kw)

    def test_orders_waiting_for_the_shop(self):
        self.order()  # payée en ligne, confirmée : comptée
        self.order(payment_method=PaymentMethod.CASH, payment_status=PaymentStatus.PENDING)  # espèces : comptée
        self.order(payment_status=PaymentStatus.PENDING)  # Wave pas encore payée
        self.order(status=OrderStatus.PROCESSING)  # déjà en préparation
        pos = self.order()
        pos.channel = OrderChannel.POS
        pos.save()
        self.order(product=make_product(make_vendor("Boutique B")))  # autre boutique
        self.assertEqual(self.counts()["commandes"], 2)

    def test_deliveries_to_assign_or_failed(self):
        for status in (DeliveryStatus.UNASSIGNED, DeliveryStatus.FAILED, DeliveryStatus.ASSIGNED, DeliveryStatus.DELIVERED):
            order = self.order(status=OrderStatus.PROCESSING)
            delivery_svc.ensure_deliveries(order)
            Delivery.objects.filter(order=order).update(status=status)
        self.assertEqual(self.counts()["livraisons"], 2)

    def test_variants_under_the_low_stock_threshold(self):
        make_product(self.vendor, stock=3)
        make_product(self.vendor, stock=0)
        hidden = make_product(self.vendor, stock=2)
        hidden.is_active = False
        hidden.save()
        self.assertEqual(self.counts()["inventaire"], 1)

    def test_counts_follow_the_employee_rights(self):
        clerk = make_user()
        VendorStaff.objects.create(vendor=self.vendor, user=clerk, role=VendorStaffRole.STAFF,
                                   can_manage_orders=True, can_manage_products=False)
        data = self.counts(clerk)
        self.assertEqual(set(data), {"commandes", "livraisons"})

    def test_another_shop_is_refused(self):
        self.client.force_authenticate(make_vendor_owner(make_vendor("Boutique C")))
        self.assertEqual(self.client.get(f"{URL}?vendor={self.vendor.pk}").status_code, 403)
