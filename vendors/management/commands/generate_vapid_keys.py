"""Affiche une nouvelle paire de clés VAPID à coller dans le .env du serveur.

    python manage.py generate_vapid_keys

À lancer sur le serveur : la clé privée ne doit circuler nulle part ailleurs.
Changer de clés désabonne tous les appareils (chacun réactive les notifications).
"""
from django.core.management.base import BaseCommand

from vendors.webpush import generate_keys


class Command(BaseCommand):
    help = "Génère les clés VAPID des notifications push (lignes pour le .env)."

    def handle(self, *args, **options):
        private_key, public_key = generate_keys()
        self.stdout.write(f"VAPID_PUBLIC_KEY={public_key}")
        self.stdout.write(f"VAPID_PRIVATE_KEY={private_key}")
        self.stdout.write("VAPID_SUBJECT=mailto:contact@zayan-sn.com")
