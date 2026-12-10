"""Espace livreur : accès donné par la boutique, livraisons du livreur
seulement, étapes qu'il peut donner, données de la cliente limitées."""
from datetime import timedelta
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework.test import APITestCase

from catalog.models import Delivery, DeliveryStatus, OrderStatus
from catalog.services import delivery as delivery_svc
from catalog.services import driver_access

from .factories import make_driver, make_order, make_product, make_user, make_vendor, make_vendor_owner

URL = "/api/livreur/livraisons/"


class DriverAccessTests(APITestCase):
    def setUp(self):
        self.vendor = make_vendor("Boutique A")
        self.owner = make_vendor_owner(self.vendor)
        self.driver = make_driver(self.vendor, name="Modou Fall", phone="77 123 45 67")
        self.access_url = f"/api/delivery/drivers/{self.driver.pk}/access/"

    @patch("catalog.delivery_views.whatsapp_service.send_text", return_value=True)
    def test_owner_gives_access_with_a_temporary_password(self, send):
        self.client.force_authenticate(self.owner)
        r = self.client.post(self.access_url)
        self.assertEqual(r.status_code, 200, r.content)
        self.driver.refresh_from_db()
        user = self.driver.user
        self.assertEqual((user.phone, user.role, user.first_name), ("771234567", "DRIVER", "Modou"))
        self.assertTrue(user.check_password(r.data["temporary_password"]))
        self.assertEqual(send.call_args.kwargs["secret"], r.data["temporary_password"])

    def test_existing_account_is_linked_without_a_new_password(self):
        user = get_user_model().objects.create(username="modou", phone="771234567")
        self.assertIsNone(driver_access.grant_access(self.driver))
        self.driver.refresh_from_db()
        self.assertEqual(self.driver.user, user)

    def test_owner_removes_access(self):
        driver_access.grant_access(self.driver)
        self.client.force_authenticate(self.owner)
        self.assertEqual(self.client.delete(self.access_url).status_code, 200)
        self.driver.refresh_from_db()
        self.assertIsNone(self.driver.user)

    def test_another_shop_cannot_give_access(self):
        self.client.force_authenticate(make_vendor_owner(make_vendor("Boutique B")))
        self.assertIn(self.client.post(self.access_url).status_code, (403, 404))


class DriverSpaceTests(APITestCase):
    def setUp(self):
        self.vendor = make_vendor("Boutique A")
        self.driver = make_driver(self.vendor, name="Modou", phone="771234567")
        driver_access.grant_access(self.driver)
        self.driver.refresh_from_db()
        self.product = make_product(self.vendor)
        self.order = make_order(vendors_products=[(self.product, 1)])
        self.delivery = self.assigned_delivery(self.order, self.driver)
        self.client.force_authenticate(self.driver.user)

    @staticmethod
    def assigned_delivery(order, driver):
        delivery_svc.ensure_deliveries(order)
        d = Delivery.objects.get(order=order, vendor=driver.vendor)
        delivery_svc.assign_driver(d, driver)
        return d

    def step(self, status, delivery=None, **extra):
        d = delivery or self.delivery
        return self.client.post(f"{URL}{d.pk}/etape/", {"status": status, **extra}, format="json")

    def test_driver_sees_only_his_deliveries(self):
        other = make_driver(self.vendor, name="Awa", phone="770000001")
        theirs = self.assigned_delivery(make_order(vendors_products=[(self.product, 1)]), other)
        r = self.client.get(URL)
        self.assertEqual([d["order_number"] for d in r.data], [self.order.order_number])
        self.assertEqual(self.step("PICKED_UP", delivery=theirs).status_code, 404)

    def test_driver_steps_move_the_order(self):
        for status in ("PICKED_UP", "OUT_FOR_DELIVERY", "DELIVERED"):
            self.assertEqual(self.step(status).status_code, 200, status)
        self.order.refresh_from_db()
        self.assertEqual(self.order.status, OrderStatus.DELIVERED)

    def test_shop_steps_are_refused(self):
        self.assertEqual(self.step("PREPARING").status_code, 400)

    def test_failure_needs_a_reason(self):
        self.step("PICKED_UP")
        self.step("OUT_FOR_DELIVERY")
        self.assertEqual(self.step("FAILED").status_code, 400)
        self.assertEqual(self.step("FAILED", failure_reason="Cliente absente").status_code, 200)

    def test_customer_contact_is_hidden_after_the_day(self):
        Delivery.objects.filter(pk=self.delivery.pk).update(
            status=DeliveryStatus.DELIVERED, delivered_at=timezone.now() - timedelta(days=2),
        )
        r = self.client.get(f"{URL}{self.delivery.pk}/")
        self.assertIsNone(r.data["customer_phone"])
        self.assertIsNone(r.data["address"])
        self.assertEqual(self.client.get(URL).data, [])

    def test_account_without_driver_profile_is_refused(self):
        self.client.force_authenticate(make_user())
        self.assertEqual(self.client.get(URL).status_code, 403)

    def test_driver_of_two_shops_sees_both(self):
        vendor_b = make_vendor("Boutique B")
        driver_b = make_driver(vendor_b, name="Modou", phone="771234567")
        driver_access.grant_access(driver_b)
        driver_b.refresh_from_db()
        self.assigned_delivery(make_order(vendors_products=[(make_product(vendor_b), 1)]), driver_b)
        self.assertEqual(len(self.client.get(URL).data), 2)
