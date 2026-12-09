"""Diagnostic WhatsApp, à lancer sur le serveur :

    python manage.py whatsapp_test 77XXXXXXX
    python manage.py whatsapp_test --recent      # 20 derniers envois
    python manage.py whatsapp_test --sessions    # sessions WhatsApp de Sendmako

Affiche la configuration Sendmako (sans la clé), envoie un message de test
au numéro donné et montre la réponse exacte de Sendmako."""

from urllib.parse import urljoin

import requests
from django.conf import settings
from django.core.management.base import BaseCommand

from catalog.models import WhatsAppOutboundMessage
from catalog.services.whatsapp import normalize_senegal_phone, whatsapp_service


class Command(BaseCommand):
    help = "Teste l'envoi WhatsApp (Sendmako) et affiche les derniers envois."

    def add_arguments(self, parser):
        parser.add_argument("numero", nargs="?")
        parser.add_argument("--recent", action="store_true")
        parser.add_argument("--sessions", action="store_true",
                            help="sessions WhatsApp de Sendmako : numéro et état")

    def handle(self, *args, numero=None, recent=False, sessions=False, **opts):
        key = settings.SENDMAKO_API_KEY or ""
        self.stdout.write(f"URL          : {settings.SENDMAKO_API_URL}")
        self.stdout.write(f"Clé API      : {'présente (' + str(len(key)) + ' caractères)' if key else 'ABSENTE'}")
        self.stdout.write(f"Session      : {settings.SENDMAKO_SESSION_ID or '(aucune)'}")
        if sessions:
            self._sessions(key)
            return
        if numero:
            self.stdout.write(f"Numéro       : {numero} -> {normalize_senegal_phone(numero) or 'INVALIDE'}")
            ok = whatsapp_service.send_text(numero, "✅ Test Zayan : si vous lisez ce message, l'envoi WhatsApp fonctionne.")
            last = WhatsAppOutboundMessage.objects.order_by("-id").first()
            self.stdout.write(self.style.SUCCESS("Résultat     : ENVOYÉ") if ok else self.style.ERROR("Résultat     : ÉCHEC"))
            if last:
                self.stdout.write(f"HTTP         : {last.http_status}")
                self.stdout.write(f"Erreur       : {last.error or '-'}")
                self.stdout.write(f"Réponse      : {last.response or '-'}")
        if recent or not numero:
            self.stdout.write("\nDerniers envois :")
            for m in WhatsAppOutboundMessage.objects.order_by("-created_at")[:20]:
                first = (m.text or "").splitlines()[0][:45] if m.text else ""
                self.stdout.write(f"  {m.created_at:%d/%m %H:%M}  {'OK ' if m.ok else 'KO '} {m.to or m.to_raw:<13} {first}  {m.error}")
                if not m.ok and m.response:
                    self.stdout.write(f"      réponse Sendmako (HTTP {m.http_status}) : {m.response[:400]}")

    def _sessions(self, key):
        """GET /api/whatsapp/sessions/ (doc Sendmako) : sans session_id,
        Sendmako envoie depuis la première session connectée."""
        url = urljoin(settings.SENDMAKO_API_URL, "/api/whatsapp/sessions/")
        try:
            r = requests.get(url, headers={"Authorization": f"Bearer {key}"}, timeout=15)
        except requests.RequestException as e:
            self.stdout.write(f"\nSessions Sendmako : erreur réseau ({e})")
            return
        self.stdout.write(f"\nSessions Sendmako (HTTP {r.status_code}) :")
        try:
            data = r.json()
        except ValueError:
            self.stdout.write(r.text[:800])
            return
        items = data if isinstance(data, list) else (data.get("results") or data.get("sessions") or data.get("data") or [data])
        for x in items if isinstance(items, list) else [items]:
            if isinstance(x, dict):
                shown = {k: v for k, v in x.items() if "qr" not in k.lower()}
                self.stdout.write(f"  {shown}")
