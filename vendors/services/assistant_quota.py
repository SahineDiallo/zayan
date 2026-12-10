"""Quota mensuel de l'assistant WhatsApp selon l'offre.

Chaque message que l'assistant traite (texte ou vocal) compte pour un. À
80 % de la limite, la boutique est prévenue une fois ; au plafond,
l'assistant répond une seule fois puis se tait jusqu'au 1er du mois."""
import math

from django.conf import settings
from django.db import transaction
from django.db.models import F
from django.utils import timezone

from catalog.services.whatsapp import whatsapp_service
from vendors.entitlements import required_plan
from vendors.models import AssistantUsage
from vendors.plans import plan_config

MONTHS = ("janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre",
          "novembre", "décembre")
WARN_SHARE = 0.8


def _month_start(now):
    return timezone.localdate(now).replace(day=1)


def month_usage(vendor):
    """Messages traités ce mois-ci."""
    row = AssistantUsage.objects.filter(vendor=vendor, month=_month_start(timezone.now())).first()
    return row.messages if row else 0


def _cap_text(limit, month):
    next_month = MONTHS[month.month % 12]
    upgrade = required_plan("assistant_messages", limit + 1)
    link = f"{settings.FRONTEND_URL.rstrip('/')}/vendeur/abonnement"
    return (f"Vous avez utilisé vos {limit} messages de l'assistant pour {MONTHS[month.month - 1]}. "
            f"Ils reviennent le 1er {next_month}. Pour continuer dès maintenant, passez à "
            f"{plan_config(upgrade)['name']} : {link}.")


def consume(vendor, phone):
    """True si l'assistant peut traiter ce message (compté), False au-delà du
    plafond (non compté). Envoie l'avertissement et la réponse de plafond."""
    now = timezone.now()
    month = _month_start(now)
    limit = plan_config(vendor.plan)["limits"].get("assistant_messages")
    notice = None
    with transaction.atomic():
        AssistantUsage.objects.get_or_create(vendor=vendor, month=month)
        row = AssistantUsage.objects.select_for_update().get(vendor=vendor, month=month)
        if limit is not None and row.messages >= limit:
            if row.capped_at is None:
                row.capped_at = now
                row.save(update_fields=["capped_at", "updated_at"])
                notice = _cap_text(limit, month)
            allowed = False
        else:
            fields = {"messages": F("messages") + 1}
            if row.capped_at is not None:
                # Plafond levé par une montée : le prochain plafond répondra.
                fields["capped_at"] = None
            count = row.messages + 1
            if limit is not None and row.warned_at is None and count >= math.ceil(limit * WARN_SHARE):
                fields["warned_at"] = now
                notice = f"Il vous reste {limit - count} messages de l'assistant ce mois-ci."
            AssistantUsage.objects.filter(pk=row.pk).update(**fields)
            allowed = True
    if notice:
        whatsapp_service.send_text(phone, notice)
    return allowed


def release(vendor):
    """Rend le message compté par consume() quand l'assistant n'a pas pu
    répondre du tout (WhatsApp refuse déjà le message d'attente)."""
    month = _month_start(timezone.now())
    AssistantUsage.objects.filter(vendor=vendor, month=month, messages__gt=0).update(
        messages=F("messages") - 1,
    )
