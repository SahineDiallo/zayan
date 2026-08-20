from django.db import migrations

DEFAULT_UNITS = [
    ("Pièce", "pce"),
    ("Millilitre", "ml"),
    ("Gramme", "g"),
    ("Kilogramme", "kg"),
    ("Litre", "L"),
    ("Coffret", "coffret"),
]


def seed_units(apps, schema_editor):
    Unit = apps.get_model("catalog", "Unit")
    for name, abbreviation in DEFAULT_UNITS:
        Unit.objects.get_or_create(name=name, defaults={"abbreviation": abbreviation})


def unseed_units(apps, schema_editor):
    Unit = apps.get_model("catalog", "Unit")
    Unit.objects.filter(name__in=[name for name, _ in DEFAULT_UNITS]).delete()


class Migration(migrations.Migration):

    dependencies = [
        ("catalog", "0002_product_management"),
    ]

    operations = [
        migrations.RunPython(seed_units, unseed_units),
    ]
