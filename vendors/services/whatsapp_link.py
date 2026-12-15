"""Relier un expéditeur WhatsApp à l'assistant d'une boutique, par code.

WhatsApp envoie parfois un identifiant masqué (LID, 14 ou 15 chiffres) au
lieu du numéro de l'expéditeur, et Sendmako ne donne aucun moyen de
retrouver le numéro. Le propriétaire obtient donc un code dans Paramètres et
l'envoie depuis son WhatsApp (« ZAYAN 482913 ») : l'identifiant reçu est
alors enregistré sur sa boutique (Vendor.whatsapp_lid)."""
import re
import secrets
from datetime import timedelta

from django.db import transaction
from django.utils import timezone

from vendors.models import Vendor, WhatsAppLinkCode

CODE_TTL = timedelta(minutes=15)
# Essais par expéditeur et par heure : deviner un code parmi un million en
# 15 minutes devient impossible.
MAX_ATTEMPTS_PER_HOUR = 5
_LINK_RE = re.compile(r"\s*zayan\s*(\d{3})\s?(\d{3})\s*", re.IGNORECASE)


def sender_id(from_raw):
    """« 97143922659519@lid » -> « 97143922659519 »."""
    return re.sub(r"\D", "", str(from_raw or "").split("@")[0])


def parse_code(body):
    """« ZAYAN 482913 », « zayan 482 913 »… -> « 482913 », sinon None."""
    match = _LINK_RE.fullmatch(body or "")
    return match.group(1) + match.group(2) if match else None


def reply_number(vendor):
    """Numéro local où répondre à un expéditeur relié : le sien est masqué."""
    return vendor.whatsapp_number or vendor.phone


def create_code(vendor):
    """Nouveau code pour la boutique ; il remplace le précédent."""
    now = timezone.now()
    while True:
        code = f"{secrets.randbelow(1_000_000):06d}"
        taken = WhatsAppLinkCode.objects.filter(code=code, expires_at__gt=now).exclude(vendor=vendor)
        if not taken.exists():
            break
    record, _ = WhatsAppLinkCode.objects.update_or_create(
        vendor=vendor, defaults={"code": code, "expires_at": now + CODE_TTL},
    )
    return record


def too_many_attempts(from_raw, exclude_pk=None):
    from catalog.models import WhatsAppInboundEvent

    attempts = WhatsAppInboundEvent.objects.filter(
        from_number=from_raw,
        received_at__gte=timezone.now() - timedelta(hours=1),
        payload__data__body__iregex=r"^\s*zayan",
    )
    if exclude_pk:
        attempts = attempts.exclude(pk=exclude_pk)
    return attempts.count() >= MAX_ATTEMPTS_PER_HOUR


@transaction.atomic
def link_sender(sender, code):
    """Relie l'expéditeur à la boutique du code (valide, non expiré) et
    consomme le code. Un expéditeur n'est relié qu'à une boutique à la fois.
    Renvoie la boutique, ou None si le code ne vaut rien."""
    if not sender or not code:
        return None
    record = (
        WhatsAppLinkCode.objects.select_for_update().select_related("vendor")
        .filter(code=code, expires_at__gt=timezone.now()).first()
    )
    if record is None:
        return None
    vendor = record.vendor
    Vendor.objects.filter(whatsapp_lid=sender).exclude(pk=vendor.pk).update(whatsapp_lid="")
    Vendor.objects.filter(pk=vendor.pk).update(whatsapp_lid=sender)
    vendor.whatsapp_lid = sender
    record.delete()
    return vendor
