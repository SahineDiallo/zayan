"""0024 created the new category tree via the historical (migration-state)
Category model, which has no custom methods — including save(), which is
what normally auto-slugs a category and computes tree_path/level. Every
category 0024 created ended up with slug=None, tree_path='', level=0 (roots
only got level right by coincidence). Backfills all three here, doing by
hand exactly what Category.save() does."""
from django.db import migrations
from django.utils.text import slugify


def forwards(apps, schema_editor):
    Category = apps.get_model("catalog", "Category")

    # Roots first, so children can read their parent's already-fixed
    # tree_path — same order Category.save() would naturally see it in if
    # each row were saved individually root-then-children.
    for root in Category.objects.filter(parent=None):
        if not root.slug:
            root.slug = slugify(root.name)
        root.tree_path = str(root.pk)
        root.level = 0
        root.save()

    for leaf in Category.objects.exclude(parent=None):
        if not leaf.slug:
            leaf.slug = slugify(leaf.name)
        parent = leaf.parent
        leaf.tree_path = f"{parent.tree_path}/{leaf.pk}" if parent.tree_path else str(parent.pk)
        leaf.level = parent.level + 1
        leaf.save()


def backwards(apps, schema_editor):
    pass  # slugs/tree_path/level are derived data — nothing to undo


class Migration(migrations.Migration):
    dependencies = [
        ("catalog", "0024_new_category_taxonomy"),
    ]

    operations = [
        migrations.RunPython(forwards, backwards),
    ]
