import hashlib
import hmac
import json
import time
from unittest.mock import patch

from django.test import TestCase, override_settings

from catalog.models import OrderStatus, PaymentStatus, WaveWebhookEvent
from .factories import make_order, make_product, make_vendor

SECRET = "wave_sn_WHS_testsecret000000000000000000"
IP = "104.155.43.220"  # one of the allow-listed Wave IPs


def _post(client, payload):
    body = json.dumps(payload).encode()
    ts = str(int(time.time()))
    sig = hmac.new(SECRET.encode(), ts.encode() + body, hashlib.sha256).hexdigest()
    return client.post(
        "/api/webhooks/wave/", data=body, content_type="application/json",
        HTTP_WAVE_SIGNATURE=f"t={ts},v1={sig}", REMOTE_ADDR=IP,
    )


@override_settings(WAVE_WEBHOOK_SECRET=SECRET, DEBUG=False)
class WaveWebhookTests(TestCase):
    def setUp(self):
        self.vendor = make_vendor(wave_number="770005544")
        self.product = make_product(self.vendor, price="2000")
        self.order = make_order(
            vendors_products=[(self.product, 1)],
            payment_status=PaymentStatus.PENDING, status=OrderStatus.PENDING,
            wave_session="cos-abc",
        )

    def test_bad_signature_rejected(self):
        body = json.dumps({"id": "EV_x", "type": "checkout.session.completed"}).encode()
        resp = self.client.post(
            "/api/webhooks/wave/", data=body, content_type="application/json",
            HTTP_WAVE_SIGNATURE="t=1,v1=bad", REMOTE_ADDR=IP,
        )
        self.assertEqual(resp.status_code, 401)

    def test_non_allowlisted_ip_rejected(self):
        body = json.dumps({"id": "EV_y", "type": "test.test_event"}).encode()
        ts = str(int(time.time()))
        sig = hmac.new(SECRET.encode(), ts.encode() + body, hashlib.sha256).hexdigest()
        resp = self.client.post(
            "/api/webhooks/wave/", data=body, content_type="application/json",
            HTTP_WAVE_SIGNATURE=f"t={ts},v1={sig}", REMOTE_ADDR="8.8.8.8",
        )
        self.assertEqual(resp.status_code, 403)

    @patch("catalog.wave_views._fire_async", lambda *a, **k: None)
    def test_checkout_completed_marks_paid(self):
        payload = {
            "id": "EV_1", "type": "checkout.session.completed",
            "data": {"id": "cos-abc", "client_reference": self.order.order_number,
                     "payment_status": "succeeded", "transaction_id": "T123"},
        }
        resp = _post(self.client, payload)
        self.assertEqual(resp.status_code, 200)
        self.order.refresh_from_db()
        self.assertEqual(self.order.payment_status, PaymentStatus.PAID)

    @patch("catalog.wave_views._fire_async", lambda *a, **k: None)
    def test_duplicate_event_is_idempotent(self):
        payload = {
            "id": "EV_2", "type": "checkout.session.completed",
            "data": {"id": "cos-abc", "client_reference": self.order.order_number,
                     "payment_status": "succeeded"},
        }
        _post(self.client, payload)
        resp = _post(self.client, payload)
        self.assertEqual(resp.status_code, 200)
        self.assertJSONEqual(resp.content, {"received": True, "duplicate": True})
        self.assertEqual(WaveWebhookEvent.objects.filter(event_id="EV_2").count(), 1)
