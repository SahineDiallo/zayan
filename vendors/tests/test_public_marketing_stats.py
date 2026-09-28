"""GET /api/public/marketing-stats/ — real, non-sensitive aggregate numbers
for marchands.zayan-sn.com's stats row (a separate static site that
fetch()es this cross-origin). No auth required; must never expose anything
finer-grained than a count/rate across the whole platform."""
from rest_framework.test import APITestCase

from catalog.models import Delivery, DeliveryStatus
from catalog.tests.factories import make_order, make_product, make_vendor, make_vendor_owner
from vendors.models import VendorStatus


class PublicMarketingStatsTests(APITestCase):
    def _get(self):
        r = self.client.get("/api/public/marketing-stats/")
        self.assertEqual(r.status_code, 200, r.content)
        return r.data

    def test_no_auth_required(self):
        # setUp is deliberately skipped — this is the whole point of the test.
        r = self.client.get("/api/public/marketing-stats/")
        self.assertEqual(r.status_code, 200)

    def test_counts_only_approved_active_vendors(self):
        make_vendor(status=VendorStatus.APPROVED)
        pending = make_vendor(status=VendorStatus.PENDING)
        inactive = make_vendor(status=VendorStatus.APPROVED)
        inactive.is_active = False
        inactive.save(update_fields=["is_active"])

        data = self._get()
        self.assertEqual(data["active_vendor_count"], 1)
        self.assertNotEqual(pending.status, VendorStatus.APPROVED)  # sanity

    def test_counts_only_active_non_archived_products(self):
        vendor = make_vendor(status=VendorStatus.APPROVED)
        make_product(vendor, name="Actif")
        draft = make_product(vendor, name="Brouillon")
        draft.is_active = False
        draft.save(update_fields=["is_active"])
        archived = make_product(vendor, name="Archivé")
        archived.is_archived = True
        archived.save(update_fields=["is_archived"])

        data = self._get()
        self.assertEqual(data["active_product_count"], 1)

    def test_delivery_rate_is_null_below_sample_threshold(self):
        """Fewer than 20 terminal deliveries -> None, not a noisy/misleading
        percentage off a handful of rows."""
        vendor = make_vendor(status=VendorStatus.APPROVED)
        owner = make_vendor_owner(vendor)
        self.client.force_authenticate(owner)
        product = make_product(vendor)
        for _ in range(5):
            order = make_order(vendors_products=[(product, 1)])
            Delivery.objects.create(order=order, vendor=vendor, status=DeliveryStatus.DELIVERED)

        data = self._get()
        self.assertIsNone(data["delivery_success_rate"])

    def test_delivery_rate_computed_once_above_threshold(self):
        vendor = make_vendor(status=VendorStatus.APPROVED)
        product = make_product(vendor)
        for _ in range(18):
            order = make_order(vendors_products=[(product, 1)])
            Delivery.objects.create(order=order, vendor=vendor, status=DeliveryStatus.DELIVERED)
        for _ in range(2):
            order = make_order(vendors_products=[(product, 1)])
            Delivery.objects.create(order=order, vendor=vendor, status=DeliveryStatus.FAILED)

        data = self._get()
        self.assertEqual(data["delivery_success_rate"], 90.0)

    def test_delivery_rate_excludes_non_terminal_statuses(self):
        vendor = make_vendor(status=VendorStatus.APPROVED)
        product = make_product(vendor)
        for _ in range(20):
            order = make_order(vendors_products=[(product, 1)])
            Delivery.objects.create(order=order, vendor=vendor, status=DeliveryStatus.DELIVERED)
        # These must not count toward the denominator at all.
        for status in (DeliveryStatus.UNASSIGNED, DeliveryStatus.ASSIGNED, DeliveryStatus.OUT_FOR_DELIVERY):
            order = make_order(vendors_products=[(product, 1)])
            Delivery.objects.create(order=order, vendor=vendor, status=status)

        data = self._get()
        self.assertEqual(data["delivery_success_rate"], 100.0)
