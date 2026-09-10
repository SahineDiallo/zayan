"""End-to-end API tests for the per-vendor delivery surface:
driver CRUD scoping, delivery assign/status/bulk-assign, quartier defaults,
driver stats, and the permission boundaries between vendors and Zayan staff.
"""

from unittest.mock import patch

from rest_framework.test import APITestCase

from catalog.models import (
    DeliveryStatus, Driver, OrderStatus, SettlementStatus, VendorQuartierDefault,
)
from catalog.services import delivery as delivery_svc
from .factories import make_driver, make_order, make_product, make_user, make_vendor, make_vendor_owner


class DriverCrudScopingTests(APITestCase):
    def setUp(self):
        self.v1 = make_vendor("Boutique A")
        self.v2 = make_vendor("Boutique B")
        self.owner1 = make_vendor_owner(self.v1)
        self.owner2 = make_vendor_owner(self.v2)
        self.staff = make_user(is_staff=True)

    def test_vendor_creates_own_driver(self):
        self.client.force_authenticate(self.owner1)
        r = self.client.post("/api/delivery/drivers/", {
            "vendor_id": str(self.v1.id), "name": "Modou", "phone": "770001122",
            "vehicle_type": "TRICYCLE", "full_name": "Modou Fall",
        }, format="json")
        self.assertEqual(r.status_code, 201, r.content)
        self.assertEqual(r.data["vehicle_type"], "TRICYCLE")
        self.assertEqual(r.data["vendor_name"], "Boutique A")
        self.assertEqual(Driver.objects.filter(vendor=self.v1).count(), 1)

    def test_vendor_cannot_create_driver_for_other_vendor(self):
        self.client.force_authenticate(self.owner1)
        r = self.client.post("/api/delivery/drivers/", {
            "vendor_id": str(self.v2.id), "name": "X", "phone": "770001122",
        }, format="json")
        self.assertEqual(r.status_code, 403)
        self.assertEqual(Driver.objects.count(), 0)

    def test_vendor_only_lists_own_drivers(self):
        make_driver(self.v1, name="A1")
        make_driver(self.v2, name="B1")
        self.client.force_authenticate(self.owner1)
        r = self.client.get("/api/delivery/drivers/")
        names = {d["name"] for d in (r.data.get("results") or r.data)}
        self.assertEqual(names, {"A1"})

    def test_vendor_cannot_update_or_delete_other_vendor_driver(self):
        other = make_driver(self.v2, name="B1")
        self.client.force_authenticate(self.owner1)
        self.assertIn(
            self.client.patch(f"/api/delivery/drivers/{other.pk}/", {"name": "hax"}, format="json").status_code,
            (403, 404),
        )
        self.assertIn(
            self.client.delete(f"/api/delivery/drivers/{other.pk}/").status_code, (403, 404),
        )
        other.refresh_from_db()
        self.assertEqual(other.name, "B1")

    def test_staff_sees_all_but_cannot_write(self):
        make_driver(self.v1, name="A1")
        make_driver(self.v2, name="B1")
        self.client.force_authenticate(self.staff)
        r = self.client.get("/api/delivery/drivers/")
        self.assertEqual(len({d["name"] for d in (r.data.get("results") or r.data)}), 2)
        w = self.client.post("/api/delivery/drivers/", {
            "vendor_id": str(self.v1.id), "name": "Z", "phone": "770000000",
        }, format="json")
        self.assertEqual(w.status_code, 403)


class DeliveryActionTests(APITestCase):
    def setUp(self):
        self.v1 = make_vendor("Shop One", wave_number="770001122")
        self.v2 = make_vendor("Shop Two", wave_number="770003344")
        self.owner1 = make_vendor_owner(self.v1)
        self.owner2 = make_vendor_owner(self.v2)
        self.p1 = make_product(self.v1, price="4000")
        self.p2 = make_product(self.v2, price="2500")
        self.d1 = make_driver(self.v1, name="Modou")
        self.d2 = make_driver(self.v2, name="Awa")

    def _delivery(self, vendor, **order_kw):
        order = make_order(vendors_products=[
            (self.p1, 1)] + ([(self.p2, 1)] if vendor == "both" else []),
            status=OrderStatus.CONFIRMED, **order_kw)
        rows = {d.vendor_id: d for d in delivery_svc.ensure_deliveries(order)}
        return order, rows

    def test_vendor_sees_only_own_deliveries(self):
        self._delivery("both")
        self.client.force_authenticate(self.owner2)
        r = self.client.get("/api/delivery/deliveries/")
        rows = r.data.get("results") or r.data
        self.assertTrue(all(row["vendor_id"] == str(self.v2.id) for row in rows))
        self.assertEqual(len(rows), 1)

    def test_assign_rejects_driver_from_other_vendor(self):
        _, rows = self._delivery("v1")
        d = rows[self.v1.id]
        self.client.force_authenticate(self.owner1)
        r = self.client.post(f"/api/delivery/deliveries/{d.pk}/assign/", {"driver_id": str(self.d2.pk)}, format="json")
        self.assertEqual(r.status_code, 400)

    def test_vendor_cannot_act_on_other_vendor_delivery(self):
        _, rows = self._delivery("both")
        d_v1 = rows[self.v1.id]
        self.client.force_authenticate(self.owner2)
        r = self.client.post(f"/api/delivery/deliveries/{d_v1.pk}/assign/", {"driver_id": str(self.d2.pk)}, format="json")
        # 404: another vendor's delivery is not in owner2's queryset at all.
        self.assertIn(r.status_code, (403, 404))
        d_v1.refresh_from_db()
        self.assertIsNone(d_v1.driver_id)

    def test_status_transition_validation(self):
        _, rows = self._delivery("v1")
        d = rows[self.v1.id]
        self.client.force_authenticate(self.owner1)
        self.client.post(f"/api/delivery/deliveries/{d.pk}/assign/", {"driver_id": str(self.d1.pk)}, format="json")
        # skip straight to DELIVERED -> rejected
        bad = self.client.post(f"/api/delivery/deliveries/{d.pk}/status/", {"status": "DELIVERED"}, format="json")
        self.assertEqual(bad.status_code, 400)

    @patch("catalog.services.wave.create_payout")
    def test_full_flow_via_api_settles_only_that_vendor(self, mock_payout):
        mock_payout.return_value = {"id": "pt-x", "status": "succeeded"}
        order, rows = self._delivery("both")
        d = rows[self.v1.id]
        self.client.force_authenticate(self.owner1)
        self.client.post(f"/api/delivery/deliveries/{d.pk}/assign/", {"driver_id": str(self.d1.pk)}, format="json")
        for s in ("PICKED_UP", "OUT_FOR_DELIVERY"):
            self.client.post(f"/api/delivery/deliveries/{d.pk}/status/", {"status": s}, format="json")
        with self.captureOnCommitCallbacks(execute=True):
            r = self.client.post(f"/api/delivery/deliveries/{d.pk}/status/",
                                 {"status": "DELIVERED", "recipient_name": "Awa"}, format="json")
        self.assertEqual(r.status_code, 200, r.content)

        order.refresh_from_db()
        self.assertEqual(order.status, OrderStatus.SHIPPED)  # v2 still pending
        self.assertTrue(order.settlements.filter(vendor=self.v1, status=SettlementStatus.PAID).exists())
        self.assertFalse(order.settlements.filter(vendor=self.v2).exists())

    def test_cod_amount_editable(self):
        _, rows = self._delivery("v1")
        d = rows[self.v1.id]
        self.client.force_authenticate(self.owner1)
        r = self.client.post(f"/api/delivery/deliveries/{d.pk}/cod/", {"cod_amount": "1750"}, format="json")
        self.assertEqual(r.status_code, 200, r.content)
        d.refresh_from_db()
        self.assertEqual(str(d.cod_amount), "1750.00")
        bad = self.client.post(f"/api/delivery/deliveries/{d.pk}/cod/", {"cod_amount": "-5"}, format="json")
        self.assertEqual(bad.status_code, 400)

    def test_bulk_assign_scopes_to_driver_vendor(self):
        _, r1 = self._delivery("v1")
        _, r2 = self._delivery("v1")
        _, rb = self._delivery("both")
        ids = [str(r1[self.v1.id].pk), str(r2[self.v1.id].pk), str(rb[self.v2.id].pk)]
        self.client.force_authenticate(self.owner1)
        r = self.client.post("/api/delivery/deliveries/bulk-assign/",
                             {"delivery_ids": ids, "driver_id": str(self.d1.pk)}, format="json")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.data["assigned"], 2)  # the v2 delivery is skipped


class QuartierDefaultApiTests(APITestCase):
    def setUp(self):
        self.v1 = make_vendor("Shop One", wave_number="770001122")
        self.owner1 = make_vendor_owner(self.v1)
        self.p1 = make_product(self.v1, price="4000")
        self.d1 = make_driver(self.v1, name="Modou")
        self.d2 = make_driver(self.v1, name="Fatou")

    def test_create_list_and_upsert(self):
        self.client.force_authenticate(self.owner1)
        r = self.client.post("/api/delivery/quartier-defaults/",
                             {"quartier": "Almadies", "driver": str(self.d1.pk)}, format="json")
        self.assertEqual(r.status_code, 201, r.content)
        # upsert same quartier -> still one row, driver changed
        self.client.post("/api/delivery/quartier-defaults/",
                         {"quartier": "Almadies", "driver": str(self.d2.pk)}, format="json")
        self.assertEqual(VendorQuartierDefault.objects.filter(vendor=self.v1, quartier="Almadies").count(), 1)
        self.assertEqual(
            VendorQuartierDefault.objects.get(vendor=self.v1, quartier="Almadies").driver_id, self.d2.pk
        )
        lst = self.client.get("/api/delivery/quartier-defaults/")
        self.assertEqual(len(lst.data.get("results") or lst.data), 1)

    def test_new_order_in_quartier_auto_assigns(self):
        VendorQuartierDefault.objects.create(vendor=self.v1, quartier="Ngor", driver=self.d1)
        order = make_order(vendors_products=[(self.p1, 1)], status=OrderStatus.CONFIRMED)
        order.shipping_quartier = "Ngor"
        order.save(update_fields=["shipping_quartier"])
        d = delivery_svc.ensure_deliveries(order)[0]
        d.refresh_from_db()
        self.assertEqual(d.driver_id, self.d1.pk)
        self.assertEqual(d.status, DeliveryStatus.ASSIGNED)


class DriverStatsApiTests(APITestCase):
    def test_stats_shape(self):
        v = make_vendor("Shop", wave_number="770001122")
        owner = make_vendor_owner(v)
        make_driver(v, name="Modou")
        self.client.force_authenticate(owner)
        r = self.client.get("/api/delivery/driver-stats/")
        self.assertEqual(r.status_code, 200)
        row = r.data["drivers"][0]
        for k in ("active_load", "delivered_7d", "success_rate", "avg_hours_to_deliver", "cod_collected_7d"):
            self.assertIn(k, row)
