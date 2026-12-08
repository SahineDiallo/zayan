"""Notifications de l'espace boutique.

``notify`` écrit l'événement (la cloche le lit) puis, après la transaction,
l'envoie en push aux appareils des membres actifs, dans un fil à part : une
notification ne ralentit ni ne bloque jamais une commande.
"""
import logging
import threading

from django.db import IntegrityError, connection, transaction
from django.db.models import Count, IntegerField, OuterRef, Subquery
from django.db.models.functions import Coalesce

from . import webpush
from .models import PushSubscription, VendorNotification, VendorStaff
from .plans import SubscriptionStatus

logger = logging.getLogger(__name__)


def _in_background(fn, *args):
    def run():
        try:
            fn(*args)
        finally:
            connection.close()  # connexion propre à ce fil

    threading.Thread(target=run, daemon=True).start()


def unread_count(membership) -> int:
    """Non-lues d'un membre : plus récentes que son « vu » (ou que son arrivée)."""
    since = membership.notifications_seen_at or membership.created_at
    return VendorNotification.objects.filter(vendor_id=membership.vendor_id, created_at__gt=since).count()


def _deliveries(notification):
    """(abonnement, nombre de non-lues de son compte) pour chaque appareil des membres actifs."""
    if notification.vendor.subscription_status == SubscriptionStatus.PAST_DUE:
        return []  # espace verrouillé : rien à ouvrir
    # Non-lues de chaque membre, comme unread_count, mais en une seule requête.
    newer = (
        VendorNotification.objects.filter(
            vendor_id=OuterRef("vendor_id"),
            created_at__gt=Coalesce(OuterRef("notifications_seen_at"), OuterRef("created_at")),
        )
        .order_by().values("vendor_id").annotate(n=Count("pk")).values("n")
    )
    memberships = VendorStaff.objects.filter(vendor=notification.vendor, suspended_at__isnull=True).annotate(
        unread=Coalesce(Subquery(newer, output_field=IntegerField()), 0),
    )
    unread = dict(memberships.values_list("user_id", "unread"))
    subscriptions = PushSubscription.objects.filter(user_id__in=unread)
    return [(s, unread[s.user_id]) for s in subscriptions]


def _deliver(notification, deliveries, urgency):
    try:
        for subscription, unread in deliveries:
            payload = {
                "title": notification.title,
                "body": notification.body,
                "url": notification.url,
                "tag": notification.dedup_key or f"zayan-{notification.pk}",
                "unread": unread,
            }
            if webpush.send(subscription, payload, urgency=urgency) == "gone":
                PushSubscription.objects.filter(pk=subscription.pk).delete()
    except Exception:  # noqa: BLE001 - jamais d'erreur visible pour une notification
        logger.exception("Envoi push de la notification %s impossible", notification.pk)


def notify(vendor, kind, title, body, url, *, dedup_key=None, urgency="normal"):
    """Crée la notification et programme son envoi push. None si déjà faite ou en cas d'erreur."""
    try:
        with transaction.atomic():
            notification = VendorNotification.objects.create(
                vendor=vendor, kind=kind, title=title[:120], body=body[:255], url=url, dedup_key=dedup_key,
            )
    except IntegrityError:
        return None  # même événement déjà notifié
    except Exception:  # noqa: BLE001
        logger.exception("Notification « %s » de la boutique %s impossible", title, vendor.pk)
        return None

    def schedule():
        try:
            deliveries = _deliveries(notification)
        except Exception:  # noqa: BLE001
            logger.exception("Destinataires de la notification %s introuvables", notification.pk)
            return
        if deliveries:
            _in_background(_deliver, notification, deliveries, urgency)

    transaction.on_commit(schedule)
    return notification
