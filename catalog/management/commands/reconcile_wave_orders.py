"""Filet de sécurité des paiements Wave des commandes (à lancer par cron
toutes les 10 minutes) :

1. Rattrapage : une commande Wave encore « en attente » dont la session Wave
   est payée est validée exactement comme par le webhook (stock, messages,
   livraison, versement immédiat à la boutique). Sans ça, si le webhook se
   perd et que la cliente ne revient pas sur la page de succès, elle a payé
   mais personne n'est prévenu.
2. Nettoyage : une commande Wave jamais payée après --cancel-after-hours est
   annulée. La session Wave est d'abord fermée (ou constatée expirée) pour
   qu'aucun paiement ne puisse arriver ensuite ; en cas de doute, on réessaie
   au passage suivant au lieu d'annuler.

    python manage.py reconcile_wave_orders
    python manage.py reconcile_wave_orders --dry-run
"""

from datetime import timedelta

from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone

from catalog import wave_views
from catalog.models import Order, OrderStatus, PaymentMethod, PaymentStatus
from catalog.services import wave

ABANDONED = "abandoned"


class Command(BaseCommand):
    help = "Valide les paiements Wave manqués et annule les commandes Wave jamais payées."

    def add_arguments(self, parser):
        parser.add_argument("--min-age-minutes", type=int, default=10,
                            help="laisse le temps au webhook normal d'arriver")
        parser.add_argument("--cancel-after-hours", type=int, default=48)
        parser.add_argument("--lookback-days", type=int, default=7)
        parser.add_argument("--dry-run", action="store_true")

    def handle(self, *args, **opts):
        now = timezone.now()
        dry = opts["dry_run"]
        cancel_before = now - timedelta(hours=opts["cancel_after_hours"])
        qs = Order.objects.filter(
            payment_method=PaymentMethod.WAVE,
            payment_status=PaymentStatus.PENDING,
            status=OrderStatus.PENDING,
            created_at__lte=now - timedelta(minutes=opts["min_age_minutes"]),
            created_at__gte=now - timedelta(days=opts["lookback_days"]),
        ).order_by("created_at")

        # Les tâches de fond (messages, livraison, versement) tournent dans des
        # threads « daemon » qui mourraient avec ce processus : ici on les
        # exécute tout de suite.
        original_fire = wave_views._fire_async
        wave_views._fire_async = lambda fn, *a: wave_views._safe(fn, *a)
        recovered = cancelled = 0
        try:
            for order in qs:
                session = None
                if order.wave_checkout_session_id:
                    try:
                        session = wave.get_checkout_session(order.wave_checkout_session_id)
                    except wave.WaveError as e:
                        self.stderr.write(f"  {order.order_number}: Wave injoignable ({e}), on réessaiera")
                        continue

                if session and session.get("payment_status") == "succeeded":
                    if dry:
                        self.stdout.write(f"  {order.order_number}: payé sur Wave, serait validé")
                        continue
                    if wave_views._apply_checkout_result(order, session, source="cron") == "paid":
                        recovered += 1
                        self.stdout.write(self.style.SUCCESS(f"  {order.order_number}: paiement rattrapé"))
                        _alert(f"Paiement Wave rattrapé · {order.order_number}",
                               "Le webhook Wave n'était pas arrivé : commande validée par la tâche de contrôle.")
                    continue

                if order.created_at > cancel_before:
                    continue
                if session and session.get("checkout_status") == "open":
                    if dry:
                        self.stdout.write(f"  {order.order_number}: session ouverte, serait fermée puis annulée")
                        continue
                    try:
                        wave.expire_checkout(order.wave_checkout_session_id)
                    except wave.WaveError as e:
                        self.stderr.write(f"  {order.order_number}: fermeture Wave impossible ({e}), on réessaiera")
                        continue
                if dry:
                    self.stdout.write(f"  {order.order_number}: jamais payé, serait annulé")
                    continue
                if _cancel_abandoned(order):
                    cancelled += 1
                    self.stdout.write(f"  {order.order_number}: annulé (jamais payé)")
        finally:
            wave_views._fire_async = original_fire
        self.stdout.write(f"{recovered} paiement(s) rattrapé(s), {cancelled} commande(s) abandonnée(s) annulée(s).")


def _cancel_abandoned(order):
    """Le stock n'est déduit qu'au paiement : rien à remettre en stock."""
    with transaction.atomic():
        locked = Order.objects.select_for_update().get(pk=order.pk)
        if locked.payment_status != PaymentStatus.PENDING or locked.status != OrderStatus.PENDING:
            return False
        locked.status = OrderStatus.CANCELLED
        locked.payment_error_code = ABANDONED
        locked.save(update_fields=["status", "payment_error_code", "updated_at"])
        locked.items.filter(status=OrderStatus.PENDING).update(status=OrderStatus.CANCELLED)
    return True


def _alert(title, body):
    try:
        from catalog.services.ops_alerts import alert_ops
        alert_ops(title, body)
    except Exception:  # noqa: BLE001
        pass
