"""Ajoute les familles « Mode et vêtements » et « Bijoux et accessoires ».

Même forme que les huit familles de beauté (0024) : deux niveaux, la famille
puis ses catégories. Les champs que Category.save() calcule (slug, level,
tree_path) sont écrits ici à la main, car une migration n'appelle pas save().

La migration ne fait qu'ajouter : une catégorie dont le nom existe déjà
(le nom est unique) est laissée telle quelle, où qu'elle soit rangée. On peut
donc la rejouer sans doublon. Le retour arrière ne supprime rien : effacer
une catégorie effacerait aussi ses produits (on_delete=CASCADE).
"""
from django.db import migrations
from django.utils.text import slugify

FAMILIES = {
    "Mode et vêtements": [
        "Robes", "Ensembles femme", "Hauts et tuniques", "Jupes", "Pantalons femme", "Abayas",
        "Chemises", "Ensembles homme", "Pantalons homme", "T-shirts et polos",
        "Grands boubous", "Kaftans", "Tissus wax", "Bazin",
        "Sandales et mules", "Escarpins", "Baskets", "Chaussures homme",
        "Vêtements fille", "Vêtements garçon",
    ],
    "Bijoux et accessoires": [
        "Colliers", "Bracelets", "Boucles d’oreilles", "Bagues", "Parures", "Chevillières",
        "Montres femme", "Montres homme",
        "Sacs à main", "Pochettes", "Portefeuilles",
        "Foulards et voiles", "Ceintures", "Lunettes de soleil", "Accessoires pour cheveux",
    ],
}


def forwards(apps, schema_editor):
    Category = apps.get_model("catalog", "Category")
    for family, leaves in FAMILIES.items():
        root = Category.objects.filter(name=family).first()
        if root is None:
            root = Category(name=family, slug=slugify(family), parent=None, level=0)
            root.tree_path = str(root.pk)
            root.save()
        for leaf_name in leaves:
            if Category.objects.filter(name=leaf_name).exists():
                continue
            leaf = Category(name=leaf_name, slug=slugify(leaf_name), parent=root, level=root.level + 1)
            leaf.tree_path = f"{root.tree_path}/{leaf.pk}" if root.tree_path else f"{root.pk}/{leaf.pk}"
            leaf.save()


class Migration(migrations.Migration):
    dependencies = [
        ("catalog", "0040_description_facultative"),
    ]

    operations = [
        migrations.RunPython(forwards, migrations.RunPython.noop),
    ]
