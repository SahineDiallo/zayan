"""Create Delivery rows for every existing order that Zayan should deliver
and that doesn't have one yet. Safe to run repeatedly.

    python manage.py backfill_deliveries
"""

from django.core.management.base import BaseCommand

from catalog.services import delivery


class Command(BaseCommand):
    help = "Backfill Delivery rows for qualifying orders."

    def handle(self, *args, **opts):
        n = delivery.backfill_deliveries()
        self.stdout.write(self.style.SUCCESS(f"Created {n} delivery row(s)."))
