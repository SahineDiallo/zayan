"""Journal des WhatsApp envoyés : réussites, refus de Sendmako cachés derrière
un HTTP 200, numéros invalides, clé absente."""
from unittest.mock import MagicMock, patch

from django.test import TestCase

from catalog.models import WhatsAppOutboundMessage
from catalog.services.whatsapp import SendmakoService


def _resp(status=200, body=None, text=""):
    r = MagicMock(status_code=status, text=text)
    r.json.return_value = body if body is not None else {}
    if status >= 400:
        import requests
        r.raise_for_status.side_effect = requests.HTTPError(str(status))
    return r


class OutboundLogTests(TestCase):
    def setUp(self):
        self.s = SendmakoService()
        self.s.api_key = "k"

    @patch("catalog.services.whatsapp.requests.post")
    def test_success_is_logged(self, post):
        post.return_value = _resp(200, {"success": True}, '{"success": true}')
        self.assertTrue(self.s.send_text("770000000", "Bonjour"))
        m = WhatsAppOutboundMessage.objects.get()
        self.assertTrue(m.ok)
        self.assertEqual(m.to, "221770000000")

    @patch("catalog.services.whatsapp.requests.post")
    def test_refusal_inside_http_200_is_a_failure(self, post):
        post.return_value = _resp(200, {"success": False, "message": "Session not connected"})
        self.assertFalse(self.s.send_text("770000000", "Bonjour"))
        self.assertEqual(WhatsAppOutboundMessage.objects.get().error, "Session not connected")

    @patch("catalog.services.whatsapp.requests.post")
    def test_http_error_is_logged_with_body(self, post):
        post.return_value = _resp(401, text='{"error":"invalid token"}')
        self.assertFalse(self.s.send_text("770000000", "Bonjour"))
        m = WhatsAppOutboundMessage.objects.get()
        self.assertEqual(m.http_status, 401)
        self.assertIn("invalid token", m.response)

    def test_invalid_number_and_missing_key_are_logged(self):
        self.assertFalse(self.s.send_text("123", "x"))
        self.s.api_key = None
        self.assertFalse(self.s.send_text("770000000", "x"))
        errors = list(WhatsAppOutboundMessage.objects.order_by("id").values_list("error", flat=True))
        self.assertIn("numéro invalide", errors[0])
        self.assertIn("clé Sendmako absente", errors[1])
