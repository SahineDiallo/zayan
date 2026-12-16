"""Ajoute la famille « Épicerie bio et naturelle » et la catégorie « Diffuseurs ».

L'épicerie (produits alimentaires bio) reste séparée de « Huiles & Produits
naturels », qui concerne la beauté. « Diffuseurs » rejoint « Parfums &
Fragrances » si cette famille existe. Comme dans 0041 et 0042 : une catégorie
n'est créée que si son nom et son slug sont libres (slug, level et tree_path
écrits à la main). Rejouable sans doublon ; le retour arrière ne supprime rien.
"""
from django.db import migrations
from django.utils.text import slugify

FAMILY = "Épicerie bio et naturelle"
CREATED = [
    "Miels", "Thés & infusions", "Cafés", "Jus & sirops naturels",
    "Céréales & farines", "Épices & condiments", "Fruits secs & noix",
    "Superaliments", "Huiles alimentaires", "Confitures & pâtes à tartiner",
    "Biscuits & snacks sains", "Coffrets gourmands",
]
PARFUMS = "Parfums & Fragrances"
DIFFUSEURS = "Diffuseurs"


def _free(Category, name):
    return not Category.objects.filter(name=name).exists() and not Category.objects.filter(slug=slugify(name)).exists()


def _add_leaf(Category, root, name):
    if not _free(Category, name):
        return
    leaf = Category(name=name, slug=slugify(name), parent=root, level=root.level + 1)
    leaf.tree_path = f"{root.tree_path or root.pk}/{leaf.pk}"
    leaf.save()


def forwards(apps, schema_editor):
    Category = apps.get_model("catalog", "Category")
    root = Category.objects.filter(name=FAMILY).first()
    if root is None:
        root = Category(name=FAMILY, slug=slugify(FAMILY), parent=None, level=0)
        root.tree_path = str(root.pk)
        root.save()
    for name in CREATED:
        _add_leaf(Category, root, name)

    parfums = Category.objects.filter(name=PARFUMS, parent__isnull=True).first()
    if parfums is not None:
        _add_leaf(Category, parfums, DIFFUSEURS)


class Migration(migrations.Migration):
    dependencies = [
        ("catalog", "0042_tenues_africaines"),
    ]

    operations = [
        migrations.RunPython(forwards, migrations.RunPython.noop),
    ]
