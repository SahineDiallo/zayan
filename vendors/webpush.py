"""Web Push écrit à la main, sans dépendance de plus (``cryptography`` et ``requests``).

- Chiffrement du contenu : RFC 8291 (aes128gcm, un seul enregistrement de 4096 octets).
- Identification du serveur auprès du service push : VAPID, RFC 8292 (jeton ES256).
Les clés viennent de VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY (``manage.py generate_vapid_keys``).
"""
import base64
import hashlib
import hmac
import json
import logging
import os
import struct
import time
from urllib.parse import urlsplit

import requests
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.asymmetric.utils import decode_dss_signature
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from django.conf import settings

logger = logging.getLogger(__name__)

RECORD_SIZE = 4096
TIMEOUT_SECONDS = 10


def _b64encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


def _b64decode(text: str) -> bytes:
    return base64.urlsafe_b64decode(text + "=" * (-len(text) % 4))


def _hmac(key: bytes, data: bytes) -> bytes:
    return hmac.new(key, data, hashlib.sha256).digest()


def _private_key(private_key_b64: str) -> ec.EllipticCurvePrivateKey:
    return ec.derive_private_key(int.from_bytes(_b64decode(private_key_b64), "big"), ec.SECP256R1())


def _public_bytes(key: ec.EllipticCurvePrivateKey) -> bytes:
    return key.public_key().public_bytes(serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint)


def generate_keys() -> tuple[str, str]:
    """Nouvelle paire VAPID : (clé privée, clé publique), en base64url sans « = »."""
    key = ec.generate_private_key(ec.SECP256R1())
    return _b64encode(key.private_numbers().private_value.to_bytes(32, "big")), _b64encode(_public_bytes(key))


def encrypt(payload: bytes, p256dh: str, auth: str, *, salt: bytes | None = None,
            private_key_b64: str | None = None) -> bytes:
    """Corps chiffré pour l'abonnement (clé p256dh et secret auth du navigateur)."""
    ua_public = _b64decode(p256dh)
    auth_secret = _b64decode(auth)
    sender = _private_key(private_key_b64) if private_key_b64 else ec.generate_private_key(ec.SECP256R1())
    as_public = _public_bytes(sender)
    salt = salt if salt is not None else os.urandom(16)

    ecdh_secret = sender.exchange(ec.ECDH(), ec.EllipticCurvePublicKey.from_encoded_point(ec.SECP256R1(), ua_public))
    prk_key = _hmac(auth_secret, ecdh_secret)
    ikm = _hmac(prk_key, b"WebPush: info\x00" + ua_public + as_public + b"\x01")
    prk = _hmac(salt, ikm)
    cek = _hmac(prk, b"Content-Encoding: aes128gcm\x00\x01")[:16]
    nonce = _hmac(prk, b"Content-Encoding: nonce\x00\x01")[:12]

    # Délimiteur 0x02 : dernier (et seul) enregistrement, sans remplissage.
    ciphertext = AESGCM(cek).encrypt(nonce, payload + b"\x02", None)
    header = salt + struct.pack("!IB", RECORD_SIZE, len(as_public)) + as_public
    return header + ciphertext


def vapid_headers(endpoint: str, *, private_key_b64: str, public_key_b64: str, subject: str,
                  now: float | None = None) -> dict:
    """En-tête Authorization VAPID pour l'origine du service push (valable 12 h)."""
    parts = urlsplit(endpoint)
    claims = {
        "aud": f"{parts.scheme}://{parts.netloc}",
        "exp": int(now if now is not None else time.time()) + 12 * 3600,
        "sub": subject,
    }
    signing_input = ".".join(
        _b64encode(json.dumps(part, separators=(",", ":")).encode())
        for part in ({"typ": "JWT", "alg": "ES256"}, claims)
    )
    der = _private_key(private_key_b64).sign(signing_input.encode(), ec.ECDSA(hashes.SHA256()))
    r, s = decode_dss_signature(der)
    token = f"{signing_input}.{_b64encode(r.to_bytes(32, 'big') + s.to_bytes(32, 'big'))}"
    return {"Authorization": f"vapid t={token}, k={public_key_b64}"}


def send(subscription, payload: dict, *, urgency: str = "normal", ttl: int = 24 * 3600) -> str:
    """Envoie à un abonnement (endpoint, p256dh, auth).

    Renvoie « sent », « gone » (abonnement expiré ou révoqué : à supprimer),
    « failed » ou « disabled » (clés VAPID absentes).
    """
    private_key, public_key = settings.VAPID_PRIVATE_KEY, settings.VAPID_PUBLIC_KEY
    if not private_key or not public_key:
        return "disabled"
    body = encrypt(json.dumps(payload, ensure_ascii=False).encode(), subscription.p256dh, subscription.auth)
    headers = {
        "Content-Encoding": "aes128gcm",
        "Content-Type": "application/octet-stream",
        "TTL": str(ttl),
        "Urgency": urgency,
        **vapid_headers(subscription.endpoint, private_key_b64=private_key, public_key_b64=public_key,
                        subject=settings.VAPID_SUBJECT),
    }
    try:
        # Jamais de redirection : elle mènerait la requête hors des services push autorisés.
        response = requests.post(
            subscription.endpoint, data=body, headers=headers, timeout=TIMEOUT_SECONDS, allow_redirects=False,
        )
    except requests.RequestException:
        logger.warning("Web Push : service injoignable (%s)", urlsplit(subscription.endpoint).netloc)
        return "failed"
    if 200 <= response.status_code < 300:
        return "sent"
    if response.status_code in (404, 410):
        return "gone"
    logger.warning("Web Push : réponse %s de %s", response.status_code, urlsplit(subscription.endpoint).netloc)
    return "failed"
