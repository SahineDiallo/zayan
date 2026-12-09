"""Masque les mots de passe temporaires d'employés déjà enregistrés en clair
dans le journal des envois WhatsApp (avant que l'invitation n'envoie au
journal une version masquée)."""
import re

from django.db import migrations

PASSWORD_LINE = re.compile(r"(Mot de passe temporaire : )(?!•)\S+")
MASK = "•••••••• (masqué)"


def mask_passwords(apps, schema_editor):
    Message = apps.get_model("catalog", "WhatsAppOutboundMessage")
    for message in Message.objects.filter(text__contains="Mot de passe temporaire : "):
        masked = PASSWORD_LINE.sub(lambda m: m.group(1) + MASK, message.text)
        if masked != message.text:
            message.text = masked
            message.save(update_fields=["text"])


class Migration(migrations.Migration):

    dependencies = [
        ("catalog", "0033_whatsappinbound_from_number_64"),
    ]

    operations = [
        migrations.RunPython(mask_passwords, migrations.RunPython.noop),
    ]
