"""Commande de diagnostic whatsapp_test : sessions Sendmako (--sessions) et
réponse de Sendmako des envois en échec (--recent)."""
from io import StringIO
from unittest.mock import MagicMock, patch

import requests
from django.core.management import call_command
from django.test import TestCase, override_settings

from catalog.models import WhatsAppOutboundMessage


def run(*args):
    out = StringIO()
    call_command("whatsapp_test", *args, stdout=out)
    return out.getvalue()


@override_settings(SENDMAKO_API_KEY="k", SENDMAKO_API_URL="https://sendmako.example/api/send-message")
class WhatsAppTestCommandTests(TestCase):
    @patch("requests.get")
    def test_sessions_are_listed_without_qr_codes(self, get):
        get.return_value = MagicMock(status_code=200, **{"json.return_value": {
            "results": [{"phone": "221770000001", "status": "connected", "qr_code": "QRSECRET"}],
        }})
        out = run("--sessions")
        self.assertEqual(get.call_args.args[0], "https://sendmako.example/api/whatsapp/sessions/")
        self.assertIn("221770000001", out)
        self.assertIn("connected", out)
        self.assertNotIn("QRSECRET", out)

    @patch("requests.get", side_effect=requests.ConnectionError("hôte injoignable"))
    def test_sessions_network_error_is_reported(self, get):
        out = run("--sessions")
        self.assertIn("réseau", out)
        self.assertIn("hôte injoignable", out)

    def test_recent_shows_the_response_of_failed_sends(self):
        WhatsAppOutboundMessage.objects.create(
            to="221770000002", kind="text", ok=False, http_status=400,
            text="Bonjour", error="HTTP 400", response='{"error": "session déconnectée"}',
        )
        out = run("--recent")
        self.assertIn('réponse Sendmako (HTTP 400) : {"error": "session déconnectée"}', out)
