"""Ops alerting for money-path failures.

Two sinks, both best-effort and never raising:
  1. Sentry (if ``SENTRY_DSN`` is configured) — full context, searchable.
  2. WhatsApp to ``ZAYAN_OPS_MSISDN`` — so a human sees it within minutes.

Deduped for 10 min per subject so one broken payout can't send a storm.
"""

import hashlib
import logging

from django.conf import settings
from django.core.cache import cache

logger = logging.getLogger("zayan.ops")

_DEDUP_SECONDS = 600


def alert_ops(subject, detail="", *, level="error", exc=None):
    """Fire an ops alert. `subject` is the short line; `detail` the body."""
    subject = str(subject).strip()
    body = str(detail).strip()

    key = "opsalert:" + hashlib.sha256(subject.encode("utf-8")).hexdigest()[:24]
    first_time = cache.add(key, 1, _DEDUP_SECONDS)

    logger.error("OPS ALERT: %s — %s", subject, body)

    # 1. Sentry
    try:
        import sentry_sdk

        if exc is not None:
            sentry_sdk.capture_exception(exc)
        else:
            sentry_sdk.capture_message(f"{subject}\n{body}".strip(), level=level)
    except Exception:  # noqa: BLE001 — Sentry not installed / not configured
        pass

    # 2. WhatsApp — only on the first occurrence within the dedup window.
    if not first_time:
        return
    number = getattr(settings, "ZAYAN_OPS_MSISDN", None)
    if not number:
        return
    try:
        from catalog.services.whatsapp import whatsapp_service

        text = f"🚨 Zayan — {subject}"
        if body:
            text += f"\n{body}"
        whatsapp_service._send(number, text)  # noqa: SLF001 — internal helper, intentional
    except Exception:  # noqa: BLE001
        logger.exception("ops alert WhatsApp send failed")
