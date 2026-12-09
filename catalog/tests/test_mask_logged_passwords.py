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


migration_0035 = importlib.import_module("catalog.migrations.0035_masquer_mots_de_passe_reponses")


class MaskLoggedResponsesTests(TestCase):
    """Migration 0035 : même chose dans la réponse de Sendmako et l'erreur
    gardées au journal, où le message peut revenir en JSON."""

    def test_passwords_in_responses_and_errors_are_masked(self):
        raw = '{"success": true, "data": {"text": "Numéro : 770004455\\nMot de passe temporaire : Gu9V-wQ_OFux\\n\\nChangez-le."}}'
        invite = WhatsAppOutboundMessage.objects.create(
            to="221770004455", kind="text", ok=False, response=raw,
            error="refusé : Mot de passe temporaire : Gu9V-wQ_OFux", text="(déjà masqué par 0034)",
        )
        other = WhatsAppOutboundMessage.objects.create(
            to="221770000000", kind="text", ok=True, response='{"success": true}', text="Commande #123",
        )
        migration_0035.mask_passwords(apps, None)
        invite.refresh_from_db()
        other.refresh_from_db()
        self.assertNotIn("Gu9V-wQ_OFux", invite.response)
        self.assertIn("Mot de passe temporaire : •••••••• (masqué)\\n\\nChangez-le.", invite.response)
        self.assertEqual(invite.error, "refusé : Mot de passe temporaire : •••••••• (masqué)")
        self.assertEqual(other.response, '{"success": true}')
        migration_0035.mask_passwords(apps, None)
        invite.refresh_from_db()
        self.assertEqual(invite.response.count("(masqué)"), 1)
