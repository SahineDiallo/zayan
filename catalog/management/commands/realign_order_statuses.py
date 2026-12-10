"""Remet d'accord articles et livraison dans les commandes faites avant que la
livraison pilote les articles. À lancer une fois après le déploiement :

    python manage.py realign_order_statuses --dry-run   # liste les écarts
    python manage.py realign_order_statuses             # les corrige

- Livraison commencée (En préparation et après) : les articles suivent.
- Articles tous marqués Livrée à la main, livraison pas finie : la livraison
  passe à Livrée (la boutique a livré ; on ne défait pas une vraie livraison).
- Autre écart : seulement listé, à vérifier à la main.
"""
from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone

from catalog.models import Delivery, DeliveryStatus, OrderStatus
from catalog.services import delivery as delivery_svc

INACTIVE = [OrderStatus.CANCELLED, OrderStatus.REFUNDED]


class Command(BaseCommand):
    help = "Aligne les articles de chaque boutique sur sa livraison (statuts cohérents)."

    def add_arguments(self, parser):
        parser.add_argument("--dry-run", action="store_true", help="liste sans rien changer")

    def handle(self, *args, dry_run=False, **opts):
        fixed = checked = 0
        deliveries = Delivery.objects.exclude(
            status__in=[DeliveryStatus.CANCELLED, DeliveryStatus.DELIVERED]
        ).select_related("order", "vendor")
        for d in deliveries:
            items = d.order.items.filter(product__vendor_id=d.vendor_id).exclude(status__in=INACTIVE)
            statuses = set(items.values_list("status", flat=True))
            expected = delivery_svc._ITEM_STATUS_FOR.get(d.status)
            label = f"{d.order.order_number} · {d.vendor.name} : livraison « {d.get_status_display()} »"
            if statuses == {OrderStatus.DELIVERED}:
                self.stdout.write(f"  {label}, articles livrés : livraison → Livrée")
                if not dry_run:
                    Delivery.objects.filter(pk=d.pk).update(
                        status=DeliveryStatus.DELIVERED,
                        delivered_at=d.delivered_at or timezone.now(), updated_at=timezone.now(),
                    )
                fixed += 1
            elif expected and statuses - {expected}:
                self.stdout.write(f"  {label} : articles → {expected.label}")
                if not dry_run:
                    with transaction.atomic():
                        delivery_svc._sync_items(d)
                fixed += 1
            elif not expected and statuses & delivery_svc.DELIVERY_DRIVEN_ITEM_STATUSES:
                self.stdout.write(f"  {label}, articles {sorted(statuses)} : à vérifier à la main")
                checked += 1
        verb = "à corriger" if dry_run else "corrigée(s)"
        self.stdout.write(f"{fixed} livraison(s) {verb}, {checked} à vérifier à la main.")
