"""Migration 0034 : les mots de passe temporaires déjà enregistrés en clair
dans le journal des envois WhatsApp sont masqués ; le reste du message, et
les autres messages, ne changent pas."""
import importlib

from django.apps import apps
from django.test import TestCase

from catalog.models import WhatsAppOutboundMessage

migration = importlib.import_module("catalog.migrations.0034_masquer_mots_de_passe_journal")


class MaskLoggedPasswordsTests(TestCase):
    def test_existing_passwords_are_masked(self):
        invite = WhatsAppOutboundMessage.objects.create(
            to="221770004455", kind="text", ok=True,
            text="Bonjour Awa\nNuméro : 770004455\nMot de passe temporaire : Gu9VowQeOFux\n\nChangez-le.",
        )
        other = WhatsAppOutboundMessage.objects.create(
            to="221770000000", kind="text", ok=True, text="Votre commande #123 est confirmée.",
        )
        migration.mask_passwords(apps, None)
        invite.refresh_from_db()
        other.refresh_from_db()
        self.assertNotIn("Gu9VowQeOFux", invite.text)
        self.assertIn("Mot de passe temporaire : •••••••• (masqué)", invite.text)
        self.assertIn("Changez-le.", invite.text)
        self.assertEqual(other.text, "Votre commande #123 est confirmée.")

    def test_already_masked_text_is_left_alone(self):
        text = "Mot de passe temporaire : •••••••• (masqué)\n\nChangez-le."
        message = WhatsAppOutboundMessage.objects.create(to="221770004455", kind="text", ok=True, text=text)
        migration.mask_passwords(apps, None)
        message.refresh_from_db()
        self.assertEqual(message.text, text)
