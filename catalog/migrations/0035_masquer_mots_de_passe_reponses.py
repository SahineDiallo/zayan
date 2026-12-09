"""Masque les mots de passe temporaires restés dans la réponse de Sendmako et
dans l'erreur gardées au journal des envois WhatsApp : Sendmako peut y renvoyer
le message, en JSON. Le texte du message est déjà masqué par 0034."""
import re

from django.db import migrations
from django.db.models import Q

PHRASE = "Mot de passe temporaire : "
# secrets.token_urlsafe : lettres, chiffres, « - » et « _ ». Le masque commence
# par « • » : un message déjà masqué ne change plus.
PASSWORD = re.compile(re.escape(PHRASE) + r"[A-Za-z0-9_-]+")
MASK = "•••••••• (masqué)"


def _mask(value):
    return PASSWORD.sub(PHRASE + MASK, value) if value else value


def mask_passwords(apps, schema_editor):
    Message = apps.get_model("catalog", "WhatsAppOutboundMessage")
    for message in Message.objects.filter(Q(response__contains=PHRASE) | Q(error__contains=PHRASE)):
        message.response = _mask(message.response)
        message.error = _mask(message.error)
        message.save(update_fields=["response", "error"])


class Migration(migrations.Migration):

    dependencies = [
        ("catalog", "0034_masquer_mots_de_passe_journal"),
    ]

    operations = [
        migrations.RunPython(mask_passwords, migrations.RunPython.noop),
    ]
