"""Liaison d'un WhatsApp à l'assistant par code.

Sendmako envoie parfois un identifiant masqué (LID, ex. 97143922659519) au
lieu du numéro de l'expéditeur : le webhook ne peut pas retrouver la
boutique. Le propriétaire obtient un code dans Paramètres, l'envoie depuis
son WhatsApp (« ZAYAN 482913 »), et l'identifiant est relié à sa boutique."""
from datetime import timedelta
from unittest.mock import patch

from django.test import override_settings
from django.utils import timezone
from rest_framework.test import APITestCase

from catalog.models import WhatsAppInboundEvent
from vendors.models import Vendor, WhatsAppLinkCode
from .factories import make_user, make_vendor, make_vendor_owner
from .test_whatsapp_webhook import SECRET, _post

URL = "/api/vendors/whatsapp-liaison/"
LID = "97143922659519"
SEND = "catalog.services.whatsapp.whatsapp_service.send_text"


def _shop():
    vendor = make_vendor()
    vendor.whatsapp_number = "771234567"
    vendor.save()
    return vendor


class LinkCodeAPITests(APITestCase):
    def setUp(self):
        self.vendor = _shop()
        self.client.force_authenticate(make_vendor_owner(self.vendor))

    def test_owner_gets_a_six_digit_code_valid_15_minutes(self):
        r = self.client.post(f"{URL}?vendor={self.vendor.id}")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertRegex(r.data["code"], r"^\d{6}$")
        record = WhatsAppLinkCode.objects.get(vendor=self.vendor)
        self.assertEqual(record.code, r.data["code"])
        self.assertAlmostEqual(
            (record.expires_at - timezone.now()).total_seconds(), 15 * 60, delta=5,
        )

    def test_a_new_code_replaces_the_old_one(self):
        first = self.client.post(f"{URL}?vendor={self.vendor.id}").data["code"]
        second = self.client.post(f"{URL}?vendor={self.vendor.id}").data["code"]
        self.assertEqual(WhatsAppLinkCode.objects.filter(vendor=self.vendor).count(), 1)
        self.assertEqual(WhatsAppLinkCode.objects.get(vendor=self.vendor).code, second)
        self.assertTrue(first)

    def test_other_users_cannot_get_a_code(self):
        self.client.force_authenticate(make_user())
        r = self.client.post(f"{URL}?vendor={self.vendor.id}")
        self.assertEqual(r.status_code, 403)
        self.assertFalse(WhatsAppLinkCode.objects.exists())

    def test_whatsapp_number_is_required(self):
        Vendor.objects.filter(pk=self.vendor.pk).update(whatsapp_number="", phone="")
        r = self.client.post(f"{URL}?vendor={self.vendor.id}")
        self.assertEqual(r.status_code, 400)
        self.assertIn("numéro WhatsApp", str(r.data))

    @override_settings(WHATSAPP_ASSISTANT_NUMBER="770000099")
    def test_status_tells_if_linked_and_where_to_write(self):
        r = self.client.get(f"{URL}?vendor={self.vendor.id}")
        self.assertEqual(r.data["linked"], False)
        self.assertEqual(r.data["assistant_number"], "770000099")
        self.assertIsNone(r.data["code"])
        Vendor.objects.filter(pk=self.vendor.pk).update(whatsapp_lid=LID)
        self.assertEqual(self.client.get(f"{URL}?vendor={self.vendor.id}").data["linked"], True)

    def test_unlink(self):
        Vendor.objects.filter(pk=self.vendor.pk).update(whatsapp_lid=LID)
        self.client.post(f"{URL}?vendor={self.vendor.id}")
        r = self.client.delete(f"{URL}?vendor={self.vendor.id}")
        self.assertEqual(r.status_code, 204)
        self.vendor.refresh_from_db()
        self.assertEqual(self.vendor.whatsapp_lid, "")
        self.assertFalse(WhatsAppLinkCode.objects.exists())


def _message(body, sender=LID, message_id="M1"):
    return {
        "event": "message.received",
        "data": {"message_id": message_id, "from": sender, "type": "conversation", "body": body},
    }


@override_settings(SENDMAKO_WEBHOOK_SECRET=SECRET)
@patch("catalog.whatsapp_views._fire_async", side_effect=lambda fn, *args: fn(*args))
class LinkByMessageTests(APITestCase):
    def setUp(self):
        self.vendor = _shop()
        WhatsAppLinkCode.objects.create(
            vendor=self.vendor, code="482913", expires_at=timezone.now() + timedelta(minutes=15),
        )

    def test_valid_code_links_the_sender_and_confirms(self, _fire):
        with patch(SEND, return_value=True) as send:
            _post(self.client, _message("Zayan 482 913"))
        self.vendor.refresh_from_db()
        self.assertEqual(self.vendor.whatsapp_lid, LID)
        self.assertFalse(WhatsAppLinkCode.objects.exists())  # usage unique
        send.assert_called_once()
        self.assertEqual(send.call_args.args[0], "771234567")
        self.assertIn(self.vendor.name, send.call_args.args[1])

    def test_wrong_or_expired_code_links_nothing(self, _fire):
        with patch(SEND) as send:
            _post(self.client, _message("ZAYAN 000000"))
            WhatsAppLinkCode.objects.update(expires_at=timezone.now() - timedelta(seconds=1))
            _post(self.client, _message("ZAYAN 482913", message_id="M2"))
        self.vendor.refresh_from_db()
        self.assertEqual(self.vendor.whatsapp_lid, "")
        send.assert_not_called()

    def test_attempts_are_limited_per_sender(self, _fire):
        for i in range(5):
            WhatsAppInboundEvent.objects.create(
                message_id=f"OLD{i}", from_number=LID,
                payload={"data": {"body": f"ZAYAN 10000{i}"}}, processed_at=timezone.now(),
            )
        with patch(SEND):
            _post(self.client, _message("ZAYAN 482913"))
        self.vendor.refresh_from_db()
        self.assertEqual(self.vendor.whatsapp_lid, "")

    def test_linking_moves_the_sender_away_from_another_shop(self, _fire):
        other = make_vendor()
        Vendor.objects.filter(pk=other.pk).update(whatsapp_lid=LID)
        with patch(SEND, return_value=True):
            _post(self.client, _message("ZAYAN 482913"))
        other.refresh_from_db()
        self.vendor.refresh_from_db()
        self.assertEqual(other.whatsapp_lid, "")
        self.assertEqual(self.vendor.whatsapp_lid, LID)


@override_settings(SENDMAKO_WEBHOOK_SECRET=SECRET)
class LinkedSenderTests(APITestCase):
    def setUp(self):
        self.vendor = _shop()
        Vendor.objects.filter(pk=self.vendor.pk).update(whatsapp_lid=LID)

    @patch("catalog.whatsapp_views._fire_async")
    def test_linked_sender_reaches_the_assistant_with_the_shop_number(self, fire):
        _post(self.client, _message("combien de ventes aujourd'hui ?"))
        fn, vendor_id, phone, body = fire.call_args.args
        self.assertEqual(fn.__name__, "_process_text_message")
        self.assertEqual(vendor_id, self.vendor.id)
        self.assertEqual(phone, "771234567")  # les réponses partent vers le numéro de la boutique
        self.assertEqual(body, "combien de ventes aujourd'hui ?")

    @patch("catalog.whatsapp_views._fire_async")
    def test_unlinked_identifier_is_still_ignored(self, fire):
        _post(self.client, _message("bonjour", sender="26464769754337"))
        fire.assert_not_called()
