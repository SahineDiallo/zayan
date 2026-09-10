import hashlib
import hmac
import time

from django.test import SimpleTestCase, override_settings

from catalog.services import wave

SECRET = "wave_sn_WHS_testsecret000000000000000000"


def _header(body: bytes, ts=None, secret=SECRET):
    ts = str(ts or int(time.time()))
    sig = hmac.new(secret.encode(), ts.encode() + body, hashlib.sha256).hexdigest()
    return f"t={ts},v1={sig}"


@override_settings(WAVE_WEBHOOK_SECRET=SECRET)
class WaveWebhookSignatureTests(SimpleTestCase):
    body = b'{"id":"EV_123","type":"checkout.session.completed"}'

    def test_valid_signature_passes(self):
        self.assertTrue(wave.verify_webhook_signature(self.body, _header(self.body)))

    def test_tampered_body_fails(self):
        header = _header(self.body)
        self.assertFalse(wave.verify_webhook_signature(self.body + b" ", header))

    def test_wrong_secret_fails(self):
        header = _header(self.body, secret="wrong")
        self.assertFalse(wave.verify_webhook_signature(self.body, header))

    def test_stale_timestamp_fails(self):
        old = int(time.time()) - 3600
        self.assertFalse(wave.verify_webhook_signature(self.body, _header(self.body, ts=old)))

    def test_missing_header_fails(self):
        self.assertFalse(wave.verify_webhook_signature(self.body, ""))

    def test_multiple_v1_one_matches(self):
        ts = str(int(time.time()))
        good = hmac.new(SECRET.encode(), ts.encode() + self.body, hashlib.sha256).hexdigest()
        header = f"t={ts},v1=deadbeef,v1={good}"
        self.assertTrue(wave.verify_webhook_signature(self.body, header))

    @override_settings(WAVE_WEBHOOK_SECRET="")
    def test_unconfigured_secret_fails_closed(self):
        self.assertFalse(wave.verify_webhook_signature(self.body, _header(self.body)))
