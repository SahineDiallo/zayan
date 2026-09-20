"""Sendmako inbound webhook: signature verification, idempotency, and vendor
phone resolution — the plumbing in front of catalog.services.assistant.
handle_message, which is mocked out here since these tests are about the
webhook's own contract, not the assistant."""
import hashlib
import hmac
import json
from unittest.mock import patch

from django.test import Client, TestCase, override_settings

from catalog.models import WhatsAppInboundEvent
from catalog.services.whatsapp import local_from_sendmako
from .factories import make_vendor

WEBHOOK_URL = "/api/webhooks/sendmako/"
SECRET = "test-secret"


def _sign(body: bytes) -> str:
    return "sha256=" + hmac.new(SECRET.encode(), body, hashlib.sha256).hexdigest()


def _post(client, payload):
    body = json.dumps(payload).encode()
    return client.post(
        WEBHOOK_URL, data=body, content_type="application/json",
        HTTP_X_WASENDER_SIGNATURE=_sign(body),
    )


class PhoneMatchingTests(TestCase):
    def test_local_from_sendmako_strips_country_code(self):
        self.assertEqual(local_from_sendmako("221771234567"), "771234567")

    def test_local_from_sendmako_strips_jid_suffix(self):
        self.assertEqual(local_from_sendmako("221771234567@s.whatsapp.net"), "771234567")

    def test_local_from_sendmako_accepts_bare_local(self):
        self.assertEqual(local_from_sendmako("771234567"), "771234567")

    def test_local_from_sendmako_rejects_garbage(self):
        self.assertIsNone(local_from_sendmako("123"))


@override_settings(SENDMAKO_WEBHOOK_SECRET=SECRET)
class WebhookTests(TestCase):
    def setUp(self):
        self.client = Client(enforce_csrf_checks=True)
        self.vendor = make_vendor()
        self.vendor.whatsapp_number = "771234567"
        self.vendor.save()

    def test_rejects_missing_signature(self):
        resp = self.client.post(
            WEBHOOK_URL, data=json.dumps({"event": "message.received"}), content_type="application/json",
        )
        self.assertEqual(resp.status_code, 401)

    def test_rejects_bad_signature(self):
        body = json.dumps({"event": "message.received"}).encode()
        resp = self.client.post(
            WEBHOOK_URL, data=body, content_type="application/json",
            HTTP_X_WASENDER_SIGNATURE="sha256=deadbeef",
        )
        self.assertEqual(resp.status_code, 401)

    @patch("catalog.whatsapp_views._fire_async")
    def test_known_vendor_text_message_dispatches(self, mock_fire):
        payload = {
            "event": "message.received",
            "data": {
                "message_id": "MSG1", "from": "221771234567", "type": "conversation",
                "body": "quel est mon stock",
            },
        }
        resp = _post(self.client, payload)
        self.assertEqual(resp.status_code, 200)
        self.assertTrue(WhatsAppInboundEvent.objects.filter(message_id="MSG1").exists())
        mock_fire.assert_called_once()
        fn, vendor_id, phone, body = mock_fire.call_args[0]
        self.assertEqual(fn.__name__, "_process_text_message")
        self.assertEqual(vendor_id, self.vendor.id)
        self.assertEqual(phone, "771234567")
        self.assertEqual(body, "quel est mon stock")

    @patch("catalog.whatsapp_views._fire_async")
    def test_unknown_number_is_ignored_not_errored(self, mock_fire):
        payload = {
            "event": "message.received",
            "data": {"message_id": "MSG2", "from": "221709999999", "type": "conversation", "body": "salut"},
        }
        resp = _post(self.client, payload)
        self.assertEqual(resp.status_code, 200)
        mock_fire.assert_not_called()

    @patch("catalog.whatsapp_views._fire_async")
    def test_duplicate_message_id_is_deduped(self, mock_fire):
        payload = {
            "event": "message.received",
            "data": {"message_id": "MSG3", "from": "221771234567", "type": "conversation", "body": "salut"},
        }
        _post(self.client, payload)
        resp = _post(self.client, payload)
        self.assertTrue(resp.json().get("duplicate"))
        self.assertEqual(WhatsAppInboundEvent.objects.filter(message_id="MSG3").count(), 1)

    @patch("catalog.whatsapp_views._fire_async")
    def test_redelivery_with_real_content_after_empty_attempt_is_processed(self, mock_fire):
        """Real bug found via live testing: WhatsApp/Baileys can redeliver
        the SAME message_id — first as an empty/undecryptable event (a
        stale Signal session, "Bad MAC"), then again a few seconds later
        once Baileys rebuilds the session and actually decrypts it. The
        first attempt must not permanently "use up" that message_id and
        cause the real, decrypted retry to be silently dropped as a
        duplicate."""
        empty_payload = {
            "event": "message.received",
            "data": {"message_id": "MSG4", "from": "221771234567", "type": "unknown", "body": ""},
        }
        resp1 = _post(self.client, empty_payload)
        self.assertEqual(resp1.status_code, 200)
        mock_fire.assert_not_called()

        real_payload = {
            "event": "message.received",
            "data": {"message_id": "MSG4", "from": "221771234567", "type": "conversation", "body": "mon stock"},
        }
        resp2 = _post(self.client, real_payload)
        self.assertFalse(resp2.json().get("duplicate"))
        mock_fire.assert_called_once()
        self.assertEqual(WhatsAppInboundEvent.objects.filter(message_id="MSG4").count(), 1)

    @patch("catalog.whatsapp_views._fire_async")
    def test_redelivery_of_already_processed_message_is_still_deduped(self, mock_fire):
        """The dedup guard must still work for genuine re-deliveries of a
        message that already dispatched successfully — only the
        empty-then-real retry case should bypass it."""
        payload = {
            "event": "message.received",
            "data": {"message_id": "MSG5", "from": "221771234567", "type": "conversation", "body": "mon stock"},
        }
        _post(self.client, payload)
        resp = _post(self.client, payload)
        self.assertTrue(resp.json().get("duplicate"))
        mock_fire.assert_called_once()

    def test_non_message_event_acked_without_processing(self):
        payload = {"event": "session.connected", "data": {"phone_number": "221771234567"}}
        resp = _post(self.client, payload)
        self.assertEqual(resp.status_code, 200)
        self.assertFalse(WhatsAppInboundEvent.objects.exists())
