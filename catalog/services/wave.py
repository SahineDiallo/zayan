"""Thin client for the Wave Business API (Checkout + Payout) and webhook
signature verification.

Money model: Zayan collects buyer payments into its own Wave wallet
(Checkout API, no aggregated_merchant_id) and later settles each vendor with
a Payout batch after delivery. See vendors/plans.py / the payments memo for
the wider design.

Three secrets, all distinct:
  WAVE_API_KEY                 Bearer token on our calls to Wave
  WAVE_REQUEST_SIGNING_SECRET  signs our outbound calls (Wave-Signature header)
  WAVE_WEBHOOK_SECRET          verifies inbound webhooks
"""

import hashlib
import hmac
import json
import logging
import time

import requests
from django.conf import settings

logger = logging.getLogger(__name__)

TIMEOUT = 15
_WEBHOOK_MAX_SKEW = 300  # seconds


def checkout_amounts(subtotal):
    """(frais, total) facturés par Wave pour un sous-total produits.

    La cliente paie le sous-total + WAVE_PAYOUT_FEE_RATE (1 % par défaut),
    qui couvre les frais Wave du reversement au vendeur. Seule source de
    vérité : utilisée pour créer la session Wave, pour l'afficher avant le
    paiement (OrderSerializer) et pour contrôler le montant reçu.
    """
    fee = round(subtotal * settings.WAVE_PAYOUT_FEE_RATE)
    return fee, round(subtotal) + fee


class WaveError(Exception):
    """A Wave API call returned a top-level error ({code, message})."""

    def __init__(self, code, message, http_status=None):
        self.code = code
        self.message = message
        self.http_status = http_status
        super().__init__(f"{code}: {message}")


def _sign(body_str):
    """Build the Wave-Signature header value for an outbound request body."""
    ts = str(int(time.time()))
    secret = settings.WAVE_REQUEST_SIGNING_SECRET
    if not secret:
        return None
    sig = hmac.new(secret.encode(), f"{ts}{body_str}".encode(), hashlib.sha256).hexdigest()
    return f"t={ts},v1={sig}"


def _request(method, path, *, body=None, idempotency_key=None):
    if not settings.WAVE_API_KEY:
        raise WaveError("not-configured", "WAVE_API_KEY is not set")

    url = f"{settings.WAVE_API_BASE}{path}"
    body_str = json.dumps(body, separators=(",", ":")) if body is not None else ""
    headers = {
        "Authorization": f"Bearer {settings.WAVE_API_KEY}",
        "Accept": "application/json",
    }
    if body is not None:
        headers["Content-Type"] = "application/json"
    if idempotency_key:
        headers["Idempotency-Key"] = idempotency_key
    signature = _sign(body_str)
    if signature:
        headers["Wave-Signature"] = signature

    resp = requests.request(
        method, url, headers=headers,
        data=body_str.encode() if body is not None else None,
        timeout=TIMEOUT,
    )

    if resp.status_code == 204 or not resp.content:
        if not resp.ok:
            raise WaveError(f"http-{resp.status_code}", resp.reason or "", resp.status_code)
        return {}
    try:
        data = resp.json()
    except ValueError:
        if not resp.ok:
            raise WaveError(f"http-{resp.status_code}", resp.text[:200], resp.status_code)
        return {}

    # Top-level error shape: {"code": ..., "message": ...} or {"error": ..., "message": ...}
    if not resp.ok or (isinstance(data, dict) and (data.get("code") or data.get("error")) and "id" not in data):
        code = data.get("code") or data.get("error") or f"http-{resp.status_code}"
        raise WaveError(code, data.get("message", ""), resp.status_code)
    return data


# --- Checkout -------------------------------------------------------------

def create_checkout_session(*, amount, client_reference, success_url, error_url,
                            restrict_payer_mobile=None):
    """amount: int|str whole XOF (no decimals). Returns the Checkout Session dict
    (id, wave_launch_url, when_expires, ...)."""
    body = {
        "amount": str(int(amount)),
        "currency": "XOF",
        "client_reference": client_reference,
        "success_url": success_url,
        "error_url": error_url,
    }
    if restrict_payer_mobile:
        body["restrict_payer_mobile"] = restrict_payer_mobile
    return _request("POST", "/v1/checkout/sessions", body=body)


def get_checkout_session(session_id):
    return _request("GET", f"/v1/checkout/sessions/{session_id}")


def find_checkout_session(client_reference):
    """Returns the first Checkout Session matching our client_reference, or None."""
    data = _request("GET", f"/v1/checkout/sessions/search?client_reference={client_reference}")
    results = data.get("result") or []
    return results[0] if results else None


def refund_checkout(session_id):
    return _request("POST", f"/v1/checkout/sessions/{session_id}/refund")


def expire_checkout(session_id):
    return _request("POST", f"/v1/checkout/sessions/{session_id}/expire")


# --- Payout (settlement) ---------------------------------------------------

def to_e164_sn(number):
    """9-digit local Senegal number (as stored on Vendor.wave_number) -> +221XXXXXXXXX."""
    digits = "".join(c for c in str(number) if c.isdigit())
    if len(digits) == 9:
        return f"+221{digits}"
    if len(digits) == 12 and digits.startswith("221"):
        return f"+{digits}"
    if str(number).startswith("+"):
        return str(number)
    return None


def create_payout(*, receive_amount, mobile, name, client_reference, idempotency_key,
                  payment_reason=None):
    """Single synchronous payout from Zayan's wallet to a mobile number.
    Returns the Payout dict — check both a top-level error (raised as WaveError)
    and a `payout_error` field on a 200 response."""
    body = {
        "currency": "XOF",
        "receive_amount": str(int(receive_amount)),
        "mobile": mobile,
        "name": name,
        "client_reference": client_reference,
    }
    if payment_reason:
        body["payment_reason"] = payment_reason[:40]
    return _request("POST", "/v1/payout", body=body, idempotency_key=idempotency_key)


def get_payout(payout_id):
    return _request("GET", f"/v1/payout/{payout_id}")


def create_payout_batch(payouts, idempotency_key):
    """payouts: list of {currency, receive_amount, name, mobile, client_reference}.
    Returns {"id": "pb-..."} — async, poll get_payout_batch()."""
    return _request("POST", "/v1/payout-batch", body={"payouts": payouts},
                    idempotency_key=idempotency_key)


def get_payout_batch(batch_id):
    return _request("GET", f"/v1/payout-batch/{batch_id}")


def reverse_payout(payout_id, idempotency_key):
    return _request("POST", f"/v1/payout/{payout_id}/reverse", idempotency_key=idempotency_key)


# --- Webhook verification ------------------------------------------------

def verify_webhook_signature(raw_body: bytes, header: str) -> bool:
    """raw_body: the exact bytes received (never a re-serialized dict).
    header: the 'Wave-Signature' header value, t=<ts>,v1=<sig>[,v1=<sig>]."""
    secret = settings.WAVE_WEBHOOK_SECRET
    if not secret or not header:
        return False
    parts = header.split(",")
    try:
        ts = parts[0].split("=", 1)[1]
        sigs = [p.split("=", 1)[1] for p in parts[1:] if p.startswith("v1=")]
    except (IndexError, ValueError):
        return False
    if not sigs:
        return False
    if not ts.isdigit() or abs(time.time() - int(ts)) > _WEBHOOK_MAX_SKEW:
        return False
    if isinstance(raw_body, str):
        raw_body = raw_body.encode()
    expected = hmac.new(secret.encode(), ts.encode() + raw_body, hashlib.sha256).hexdigest()
    return any(hmac.compare_digest(expected, s) for s in sigs)
