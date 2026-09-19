"""Sendmako inbound webhook — WhatsApp -> the vendor assistant.

  POST /api/webhooks/sendmako/     Sendmako -> us (message.received, etc.)

Structurally mirrors wave_views.wave_webhook: csrf-exempt function view,
HMAC signature check, an idempotency-guard row per event, ack fast (200)
even if processing fails so Sendmako doesn't retry-storm us.
"""

import json
import logging
import threading

from django.http import JsonResponse
from django.utils import timezone
from django.views.decorators.csrf import csrf_exempt

from catalog.models import WhatsAppInboundEvent
from catalog.services import whatsapp
from vendors.models import Vendor

logger = logging.getLogger(__name__)


def _fire_async(fn, *args):
    threading.Thread(target=_safe, args=(fn, *args), daemon=True).start()


def _safe(fn, *args):
    try:
        fn(*args)
    except Exception:  # noqa: BLE001 — best-effort background processing
        logger.exception("async WhatsApp task %s failed", getattr(fn, "__name__", fn))


def _resolve_vendor(local_phone):
    return Vendor.objects.filter(whatsapp_number=local_phone).first() or \
        Vendor.objects.filter(phone=local_phone).first()


def _process_text_message(vendor_id, phone, body):
    from vendors.models import Vendor as VendorModel
    from catalog.services.assistant import handle_message

    vendor = VendorModel.objects.get(id=vendor_id)
    handle_message(vendor, phone, body)


def _process_voice_message(vendor_id, phone, media):
    """Phase 2 stub — voice notes are acknowledged but not yet transcribed.
    See the Wolof-transcription discussion: this is the one piece with real
    technical uncertainty and is deliberately not wired to handle_message yet."""
    from vendors.models import Vendor as VendorModel

    vendor = VendorModel.objects.get(id=vendor_id)
    whatsapp.whatsapp_service.send_text(
        phone, "Les messages vocaux arrivent bientôt — écrivez votre demande pour l'instant."
    )


@csrf_exempt
def sendmako_webhook(request):
    if request.method != "POST":
        return JsonResponse({"error": "method not allowed"}, status=405)

    raw = request.body
    if not whatsapp.verify_webhook_signature(raw, request.META.get("HTTP_X_SENDMAKO_SIGNATURE", "")):
        return JsonResponse({"error": "invalid signature"}, status=401)

    try:
        event = json.loads(raw.decode())
    except (ValueError, UnicodeDecodeError):
        return JsonResponse({"error": "bad body"}, status=400)

    event_type = event.get("event", "")
    data = event.get("data") or {}

    if event_type != "message.received":
        return JsonResponse({"received": True})

    message_id = data.get("message_id")
    if not message_id:
        return JsonResponse({"error": "missing message_id"}, status=400)

    from_raw = data.get("from", "")
    log, created = WhatsAppInboundEvent.objects.get_or_create(
        message_id=message_id,
        defaults={"from_number": from_raw, "payload": event},
    )
    if not created:
        return JsonResponse({"received": True, "duplicate": True})

    local_phone = whatsapp.local_from_sendmako(from_raw)
    vendor = _resolve_vendor(local_phone) if local_phone else None
    if not vendor:
        logger.info("Sendmako message from unknown number %s — ignored", from_raw)
        log.processed_at = timezone.now()
        log.save(update_fields=["processed_at"])
        return JsonResponse({"received": True})

    try:
        msg_type = data.get("type", "")
        if msg_type == "audioMessage" and data.get("media"):
            _fire_async(_process_voice_message, vendor.id, local_phone, data["media"])
        elif data.get("body"):
            _fire_async(_process_text_message, vendor.id, local_phone, data["body"])
        log.processed_at = timezone.now()
        log.save(update_fields=["processed_at"])
    except Exception as e:  # noqa: BLE001
        logger.exception("Sendmako webhook %s processing failed", message_id)
        log.process_error = str(e)
        log.save(update_fields=["process_error"])
    return JsonResponse({"received": True})
