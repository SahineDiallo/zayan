"""Envoi Web Push écrit à la main : chiffrement (RFC 8291), signature VAPID (RFC 8292), envoi."""
import base64
import json
from io import StringIO
from types import SimpleNamespace
from unittest import mock

import requests
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.asymmetric.utils import encode_dss_signature
from django.core.management import call_command
from django.test import SimpleTestCase, override_settings

from vendors import webpush


def b64(text):
    return base64.urlsafe_b64decode(text + "=" * (-len(text) % 4))


# Exemple de la RFC 8291, section 5 et annexe A.
RFC = {
    "plaintext": b"When I grow up, I want to be a watermelon",
    "auth": "BTBZMqHH6r4Tts7J_aSIgg",
    "ua_public": "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4",
    "as_private": "yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw",
    "salt": "DGv6ra1nlYgDCS1FRnbzlw",
    "body": (
        "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27ml"
        "mlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPT"
        "pK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN"
    ),
}

PRIVATE, PUBLIC = webpush.generate_keys()
KEYS = {"VAPID_PRIVATE_KEY": PRIVATE, "VAPID_PUBLIC_KEY": PUBLIC, "VAPID_SUBJECT": "mailto:contact@zayan-sn.com"}
SUBSCRIPTION = SimpleNamespace(
    endpoint="https://fcm.googleapis.com/fcm/send/abc123",
    p256dh=RFC["ua_public"],
    auth=RFC["auth"],
)


class EncryptTests(SimpleTestCase):
    def test_rfc8291_exemple(self):
        body = webpush.encrypt(
            RFC["plaintext"], RFC["ua_public"], RFC["auth"],
            salt=b64(RFC["salt"]), private_key_b64=RFC["as_private"],
        )
        self.assertEqual(body, b64(RFC["body"]))


class VapidTests(SimpleTestCase):
    def test_vapid_signature_valide(self):
        now = 1_800_000_000
        headers = webpush.vapid_headers(
            "https://fcm.googleapis.com/fcm/send/abc123",
            private_key_b64=PRIVATE, public_key_b64=PUBLIC, subject="mailto:contact@zayan-sn.com", now=now,
        )
        scheme, params = headers["Authorization"].split(" ", 1)
        self.assertEqual(scheme, "vapid")
        parts = dict(p.strip().split("=", 1) for p in params.split(","))
        self.assertEqual(parts["k"], PUBLIC)
        header_b64, claims_b64, signature_b64 = parts["t"].split(".")
        self.assertEqual(json.loads(b64(header_b64)), {"typ": "JWT", "alg": "ES256"})
        claims = json.loads(b64(claims_b64))
        self.assertEqual(claims["aud"], "https://fcm.googleapis.com")
        self.assertEqual(claims["sub"], "mailto:contact@zayan-sn.com")
        self.assertTrue(now < claims["exp"] <= now + 24 * 3600)
        signature = b64(signature_b64)
        der = encode_dss_signature(int.from_bytes(signature[:32], "big"), int.from_bytes(signature[32:], "big"))
        public = ec.EllipticCurvePublicKey.from_encoded_point(ec.SECP256R1(), b64(PUBLIC))
        public.verify(der, f"{header_b64}.{claims_b64}".encode(), ec.ECDSA(hashes.SHA256()))  # lève si faux


@override_settings(**KEYS)
class SendTests(SimpleTestCase):
    def test_send_en_tetes(self):
        with mock.patch.object(webpush.requests, "post", return_value=SimpleNamespace(status_code=201)) as post:
            result = webpush.send(SUBSCRIPTION, {"title": "Nouvelle commande"}, urgency="high", ttl=3600)
        self.assertEqual(result, "sent")
        url, kwargs = post.call_args[0][0], post.call_args[1]
        self.assertEqual(url, SUBSCRIPTION.endpoint)
        headers = kwargs["headers"]
        self.assertEqual(headers["Content-Encoding"], "aes128gcm")
        self.assertEqual(headers["TTL"], "3600")
        self.assertEqual(headers["Urgency"], "high")
        self.assertTrue(headers["Authorization"].startswith("vapid t="))
        self.assertLessEqual(kwargs["timeout"], 10)
        self.assertNotIn(b"Nouvelle commande", kwargs["data"])

    def test_send_ne_suit_pas_les_redirections(self):
        # Une redirection enverrait la requête hors des services push autorisés.
        with mock.patch.object(webpush.requests, "post", return_value=SimpleNamespace(status_code=307)) as post:
            self.assertEqual(webpush.send(SUBSCRIPTION, {"title": "x"}), "failed")
        self.assertIs(post.call_args[1].get("allow_redirects"), False)

    def test_send_410_gone(self):
        for status in (404, 410):
            with mock.patch.object(webpush.requests, "post", return_value=SimpleNamespace(status_code=status)):
                self.assertEqual(webpush.send(SUBSCRIPTION, {"title": "x"}), "gone")

    def test_send_erreur_reseau_failed(self):
        with mock.patch.object(webpush.requests, "post", side_effect=requests.Timeout()):
            self.assertEqual(webpush.send(SUBSCRIPTION, {"title": "x"}), "failed")
        with mock.patch.object(webpush.requests, "post", return_value=SimpleNamespace(status_code=500)):
            self.assertEqual(webpush.send(SUBSCRIPTION, {"title": "x"}), "failed")

    @override_settings(VAPID_PRIVATE_KEY="", VAPID_PUBLIC_KEY="")
    def test_send_sans_cles_disabled(self):
        with mock.patch.object(webpush.requests, "post") as post:
            self.assertEqual(webpush.send(SUBSCRIPTION, {"title": "x"}), "disabled")
        post.assert_not_called()


class GenerateKeysCommandTests(SimpleTestCase):
    def test_commande_generate_vapid_keys(self):
        out = StringIO()
        call_command("generate_vapid_keys", stdout=out)
        lines = dict(line.split("=", 1) for line in out.getvalue().strip().splitlines() if "=" in line)
        self.assertEqual(set(lines), {"VAPID_PUBLIC_KEY", "VAPID_PRIVATE_KEY", "VAPID_SUBJECT"})
        self.assertEqual(len(b64(lines["VAPID_PUBLIC_KEY"])), 65)
        self.assertEqual(len(b64(lines["VAPID_PRIVATE_KEY"])), 32)
