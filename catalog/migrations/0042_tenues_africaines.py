"""Ajoute la famille « Tenues africaines ».

Grands boubous, kaftans, tissus wax et bazin, créés par 0041 sous « Mode et
vêtements », la rejoignent : ils ne sont déplacés que s'ils sont encore sous
« Mode et vêtements » (une catégorie rangée ailleurs à la main reste où
elle est). Les autres catégories sont créées si leur nom est libre, comme
dans 0041 (slug, level et tree_path écrits à la main). Rejouable sans
doublon ; le retour arrière ne supprime ni ne déplace rien.
"""
from django.db import migrations
from django.utils.text import slugify

FAMILY = "Tenues africaines"
FROM_FAMILY = "Mode et vêtements"
MOVED = ["Grands boubous", "Kaftans", "Tissus wax", "Bazin"]
CREATED = [
    "Tailles basses", "Ndokettes", "Robes africaines",
    "Costumes africains", "Sabadors", "Djellabas",
    "Tenues africaines enfant",
    "Pagnes tissés", "Babouches",
]


def forwards(apps, schema_editor):
    Category = apps.get_model("catalog", "Category")
    root = Category.objects.filter(name=FAMILY).first()
    if root is None:
        root = Category(name=FAMILY, slug=slugify(FAMILY), parent=None, level=0)
        root.tree_path = str(root.pk)
        root.save()
    root_path = root.tree_path or str(root.pk)

    for name in MOVED:
        leaf = Category.objects.filter(name=name, parent__name=FROM_FAMILY).first()
        if leaf is None:
            continue
        Category.objects.filter(pk=leaf.pk).update(
            parent=root, level=root.level + 1, tree_path=f"{root_path}/{leaf.pk}",
        )

    for name in CREATED:
        if Category.objects.filter(name=name).exists():
            continue
        leaf = Category(name=name, slug=slugify(name), parent=root, level=root.level + 1)
        leaf.tree_path = f"{root_path}/{leaf.pk}"
        leaf.save()


class Migration(migrations.Migration):
    dependencies = [
        ("catalog", "0041_categories_mode_bijoux"),
    ]

    operations = [
        migrations.RunPython(forwards, migrations.RunPython.noop),
    ]
