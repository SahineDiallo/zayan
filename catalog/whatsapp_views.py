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
from vendors.services import whatsapp_link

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


def _recent_customer_order(local_phone):
    from datetime import timedelta
    from catalog.models import Order
    since = timezone.now() - timedelta(days=60)
    return (Order.objects.filter(customer_phone__endswith=local_phone, created_at__gte=since)
            .order_by("-created_at").first())


def _replied_recently(from_raw, current_pk):
    from datetime import timedelta
    since = timezone.now() - timedelta(hours=6)
    return (WhatsAppInboundEvent.objects.filter(from_number=from_raw, received_at__gte=since, processed_at__isnull=False)
            .exclude(pk=current_pk).exists())


def _reply_to_customer(order_id, phone):
    from catalog.models import Order
    order = Order.objects.get(id=order_id)
    whatsapp.whatsapp_service.send_text(
        phone,
        f"Bonjour, ce numéro envoie les messages automatiques de Zayan et n'est pas lu.\n\n"
        f"Pour votre commande #{order.order_number} :\n{whatsapp._contact_line(order)}",
    )


def _link_sender(from_raw, sender, code, log):
    """« ZAYAN 482913 » envoyé par un expéditeur inconnu : relie-le à la
    boutique du code. Code faux ou expiré : rien, sans réponse (pas d'indice
    pour qui chercherait à deviner)."""
    if whatsapp_link.too_many_attempts(from_raw, exclude_pk=log.pk):
        logger.warning("Liaison WhatsApp : trop d'essais pour %s, ignoré", from_raw)
        return
    vendor = whatsapp_link.link_sender(sender, code)
    if vendor:
        _fire_async(_confirm_link, vendor.id)


def _confirm_link(vendor_id):
    vendor = Vendor.objects.get(id=vendor_id)
    whatsapp.whatsapp_service.send_text(
        whatsapp_link.reply_number(vendor),
        f"C’est fait : ce WhatsApp est relié à l’assistant de « {vendor.name} ». "
        f"Écrivez-lui ici, par exemple « Combien de ventes aujourd’hui ? ».",
    )


def _send_waiting(vendor, phone, text):
    """Envoie le message d'attente. S'il échoue, la réponse échouerait
    aussi : on n'appelle pas le modèle et on rend le message au quota."""
    from vendors.services.assistant_quota import release

    if whatsapp.whatsapp_service.send_text(phone, text):
        return True
    logger.warning("Message d'attente refusé par WhatsApp pour %s, assistant non lancé", phone)
    release(vendor)
    return False


def _process_text_message(vendor_id, phone, body):
    from vendors.models import Vendor as VendorModel
    from catalog.services.assistant import handle_message
    from vendors.services.assistant_quota import consume

    vendor = VendorModel.objects.get(id=vendor_id)
    # Le quota passe avant tout : au-delà, ni message d'attente ni modèle.
    if not consume(vendor, phone):
        return
    if not _send_waiting(vendor, phone, "⏳ Un instant, je regarde ça..."):
        return
    handle_message(vendor, phone, body)


def _process_voice_message(vendor_id, phone, media):
    """Voice note (French or Wolof) -> transcribed/translated French text ->
    the same handle_message pipeline text messages already go through. The
    vendor always gets a French reply either way (see the phase-2 scoping
    discussion — responding in Wolof is a separate, later phase)."""
    from vendors.models import Vendor as VendorModel
    from catalog.services.assistant import handle_message
    from catalog.services.llm_provider import transcribe_audio
    from vendors.services.assistant_quota import consume

    vendor = VendorModel.objects.get(id=vendor_id)
    if not consume(vendor, phone):
        return
    if not _send_waiting(vendor, phone, "⏳ Un instant, j'écoute votre message..."):
        return
    audio_bytes = whatsapp.decrypt_media(media)
    if not audio_bytes:
        whatsapp.whatsapp_service.send_text(
            phone, "Message vocal illisible, pouvez-vous réessayer ou écrire votre demande ?"
        )
        return

    text = transcribe_audio(audio_bytes, media.get("mimetype", "audio/ogg"))
    if not text:
        whatsapp.whatsapp_service.send_text(
            phone, "Je n'ai pas compris le message vocal, pouvez-vous réessayer ou écrire votre demande ?"
        )
        return

    handle_message(vendor, phone, text)


@csrf_exempt
def sendmako_webhook(request):
    if request.method != "POST":
        return JsonResponse({"error": "method not allowed"}, status=405)

    raw = request.body
    if not whatsapp.verify_webhook_signature(raw, request.META.get("HTTP_X_WASENDER_SIGNATURE", "")):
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

    msg_type = data.get("type", "")
    has_content = (msg_type == "audioMessage" and bool(data.get("media"))) or bool(data.get("body"))

    from_raw = str(data.get("from", ""))[:64]
    log, created = WhatsAppInboundEvent.objects.get_or_create(
        message_id=message_id,
        defaults={"from_number": from_raw, "payload": event},
    )
    if not created:
        # Sendmako/Baileys can legitimately redeliver the SAME message_id
        # more than once: a WhatsApp send that first arrives encrypted with
        # a stale Signal session (Bad MAC) decrypts to nothing (empty body,
        # type "unknown"/"protocolMessage"), then a retry a few seconds
        # later actually decrypts it and resends real content under the
        # identical id. We only ever mark a row `processed_at` once it had
        # real content to act on (see below), so a prior empty attempt
        # leaves the door open for this retry instead of permanently
        # "using up" the message_id as a false duplicate.
        if log.processed_at:
            return JsonResponse({"received": True, "duplicate": True})
        log.from_number = from_raw
        log.payload = event

    if not has_content:
        # Nothing usable yet (still-encrypted retry in flight) — don't mark
        # processed_at, so a later redelivery of this same id can still
        # come through once it actually decrypts.
        log.save(update_fields=["from_number", "payload"])
        return JsonResponse({"received": True})

    local_phone = whatsapp.local_from_sendmako(from_raw)
    vendor = _resolve_vendor(local_phone) if local_phone else None
    reply_phone = local_phone
    if not vendor:
        # Expéditeur masqué (LID) relié à une boutique par code : on répond
        # au numéro de la boutique, le sien est inconnu.
        sender = whatsapp_link.sender_id(from_raw)
        linked = Vendor.objects.filter(whatsapp_lid=sender).first() if sender else None
        if linked and (local_phone or whatsapp_link.reply_number(linked)):
            vendor = linked
            reply_phone = local_phone or whatsapp_link.reply_number(linked)
        else:
            code = whatsapp_link.parse_code(data.get("body")) if msg_type == "conversation" else None
            if code:
                _link_sender(from_raw, sender, code, log)
                log.processed_at = timezone.now()
                log.save(update_fields=["processed_at", "from_number", "payload"])
                return JsonResponse({"received": True})
    if not vendor:
        # Une cliente qui répond à un message de commande : personne ne lit ce
        # numéro pour elle, on lui indique qui contacter (une fois toutes les
        # 6 h au plus, pour ne pas répondre à chacun de ses messages).
        order = _recent_customer_order(local_phone) if local_phone else None
        if order and not _replied_recently(from_raw, log.pk):
            _fire_async(_reply_to_customer, order.id, local_phone)
        else:
            logger.info("Sendmako message from unknown number %s — ignored", from_raw)
        log.processed_at = timezone.now()
        log.save(update_fields=["processed_at", "from_number", "payload"])
        return JsonResponse({"received": True})

    try:
        if msg_type == "audioMessage" and data.get("media"):
            _fire_async(_process_voice_message, vendor.id, reply_phone, data["media"])
        elif data.get("body"):
            _fire_async(_process_text_message, vendor.id, reply_phone, data["body"])
        log.processed_at = timezone.now()
        log.save(update_fields=["processed_at", "from_number", "payload"])
    except Exception as e:  # noqa: BLE001
        logger.exception("Sendmako webhook %s processing failed", message_id)
        log.process_error = str(e)
        log.save(update_fields=["process_error", "from_number", "payload"])
    return JsonResponse({"received": True})
