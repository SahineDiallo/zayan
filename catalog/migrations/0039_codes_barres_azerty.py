"""Répare les codes-barres enregistrés depuis une douchette réglée en QWERTY
sur un ordinateur AZERTY (« &é"'(-è_çà » au lieu de « 1234567890 »).

La caisse et les formulaires envoient maintenant les chiffres : sans cette
réparation, ces produits ne seraient plus retrouvés au scan. Un code dont la
version en chiffres existe déjà sur une autre variante est laissé tel quel."""
from django.db import migrations

AZERTY = '&é"\'(-è_çà'
AZERTY_ONLY = set('&é"\'(è_çà')
TO_DIGITS = str.maketrans(AZERTY, "1234567890")


def repair_azerty_barcodes(apps, schema_editor):
    ProductVariant = apps.get_model("catalog", "ProductVariant")
    for variant in ProductVariant.objects.exclude(barcode__isnull=True).exclude(barcode=""):
        code = variant.barcode
        if not AZERTY_ONLY & set(code) or not all(c.isdigit() or c in AZERTY for c in code):
            continue
        fixed = code.translate(TO_DIGITS)
        if ProductVariant.objects.filter(barcode=fixed).exists():
            continue
        ProductVariant.objects.filter(pk=variant.pk).update(barcode=fixed)


class Migration(migrations.Migration):
    dependencies = [("catalog", "0038_comptabilite_livreurs")]

    operations = [migrations.RunPython(repair_azerty_barcodes, migrations.RunPython.noop)]
