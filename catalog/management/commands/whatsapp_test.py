"""Diagnostic WhatsApp, à lancer sur le serveur :

    python manage.py whatsapp_test 77XXXXXXX
    python manage.py whatsapp_test --recent      # 20 derniers envois

Affiche la configuration Sendmako (sans la clé), envoie un message de test
au numéro donné et montre la réponse exacte de Sendmako."""

from django.conf import settings
from django.core.management.base import BaseCommand

from catalog.models import WhatsAppOutboundMessage
from catalog.services.whatsapp import normalize_senegal_phone, whatsapp_service


class Command(BaseCommand):
    help = "Teste l'envoi WhatsApp (Sendmako) et affiche les derniers envois."

    def add_arguments(self, parser):
        parser.add_argument("numero", nargs="?")
        parser.add_argument("--recent", action="store_true")

    def handle(self, *args, numero=None, recent=False, **opts):
        key = settings.SENDMAKO_API_KEY or ""
        self.stdout.write(f"URL          : {settings.SENDMAKO_API_URL}")
        self.stdout.write(f"Clé API      : {'présente (' + str(len(key)) + ' caractères)' if key else 'ABSENTE'}")
        self.stdout.write(f"Session      : {settings.SENDMAKO_SESSION_ID or '(aucune)'}")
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
