from django.db import migrations

DEFAULT_ATTRIBUTES = {
    "Couleur": ["Rouge", "Rose", "Nude", "Corail", "Noir", "Doré", "Argenté"],
    "Taille": ["XS", "S", "M", "L", "XL"],
    "Contenance": ["15ml", "30ml", "50ml", "100ml", "250ml", "500ml"],
    "Teinte": ["Ivoire", "Beige clair", "Beige doré", "Caramel", "Ébène"],
    "Parfum": ["Sans parfum", "Vanille", "Rose", "Lavande", "Agrumes"],
    "Type de peau": ["Peau sèche", "Peau grasse", "Peau mixte", "Peau sensible", "Tous types de peau"],
    "Texture": ["Crème", "Gel", "Huile", "Mousse", "Poudre", "Fluide"],
    "Finition": ["Mat", "Satiné", "Brillant", "Naturel"],
}


def seed_attributes(apps, schema_editor):
    ProductAttribute = apps.get_model("catalog", "ProductAttribute")
    ProductAttributeValue = apps.get_model("catalog", "ProductAttributeValue")
    for attribute_name, values in DEFAULT_ATTRIBUTES.items():
        attribute, _ = ProductAttribute.objects.get_or_create(name=attribute_name)
        for value in values:
            ProductAttributeValue.objects.get_or_create(attribute=attribute, value=value)


def unseed_attributes(apps, schema_editor):
    ProductAttribute = apps.get_model("catalog", "ProductAttribute")
    ProductAttribute.objects.filter(name__in=DEFAULT_ATTRIBUTES.keys()).delete()


class Migration(migrations.Migration):

    dependencies = [
        ("catalog", "0003_seed_units"),
    ]

    operations = [
        migrations.RunPython(seed_attributes, unseed_attributes),
    ]
