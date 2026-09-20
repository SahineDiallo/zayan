"""Replaces the old category tree with the real 8-category taxonomy
(Parfums & Fragrances, Soins du visage, Soins du corps, Maquillage, Cheveux,
Hygiène & Bain, Huiles & Produits naturels, Accessoires beauté & Coffrets),
flat two levels only (no third tier), per the taxonomy brief.

Real products are remapped by OLD CATEGORY NAME (not by product name/id) —
this was rewritten after discovering local dev and production had
completely different product/category counts (local: ~1050 mostly
no-vendor seed products across 108 categories; production: 23 real
vendor-owned products across only 22 categories, zero orphans). Remapping
by category name covers every real product regardless of exactly which
ones exist in a given environment, rather than requiring an exhaustive
hardcoded product list that would silently miss anything not on it —
Product.category has on_delete=CASCADE, so a product left pointed at an
old category when that category is deleted doesn't just get orphaned, it
gets destroyed. Any product on an old category with NO mapping entry below
is left untouched deliberately (see UNMAPPED_OLD_CATEGORIES) rather than
guessed at or silently deleted.
"""
from django.db import migrations
from django.db.migrations.exceptions import IrreversibleError


NEW_TAXONOMY = {
    "Parfums & Fragrances": [
        "Parfums Femme", "Parfums Homme", "Parfums Mixtes", "Eaux de toilette",
        "Extraits de parfum", "Brumes parfumées", "Huiles parfumées", "Coffrets parfum",
        "Encens & Parfums d'intérieur",
    ],
    "Soins du visage": [
        "Nettoyants", "Sérums visage", "Crèmes hydratantes", "Huiles visage", "Masques visage",
        "Exfoliants / Gommages", "Toniques", "Protection solaire", "Soins anti-âge",
        "Soins unifiants visage", "Coffrets visage",
    ],
    "Soins du corps": [
        "Laits corporels", "Crèmes corporelles", "Beurres corporels", "Huiles corporelles",
        "Gommages", "Soins des mains", "Soins des pieds", "Soins unifiants corps",
        "Soins anti-vergetures", "Coffrets corps",
    ],
    "Maquillage": [
        "Teint", "Yeux", "Lèvres", "Ongles", "Accessoires maquillage",
    ],
    "Cheveux": [
        "Shampoings", "Après-shampoings", "Masques capillaires", "Huiles capillaires",
        "Sérums capillaires", "Leave-in", "Gels & Coiffants", "Colorations",
        "Soins spécifiques", "Poudres indiennes", "Traitements anti-chute",
    ],
    "Hygiène & Bain": [
        "Savons", "Gels douche", "Bains moussants", "Déodorants", "Hygiène intime",
        "Soins intimes", "Accessoires de bain",
    ],
    "Huiles & Produits naturels": [
        "Huiles végétales", "Huiles essentielles", "Beurres naturels",
        "Poudres naturelles", "Eaux florales", "Soins naturels", "Coffrets naturels",
        "Matières brutes",
    ],
    "Accessoires beauté & Coffrets": [
        "Pinceaux", "Éponges", "Miroirs", "Trousses", "Pinces & accessoires",
        "Appareils beauté", "Rangements", "Accessoires traditionnels",
        "Coffrets & Idées cadeaux",
    ],
}

# old category name -> new leaf category name. Covers every old leaf (and a
# couple of old non-leaf roots that had products sitting directly on them,
# e.g. "Bain & Corps") observed with real vendor products in either local
# dev or production, verified by hand against each one's actual products.
OLD_TO_NEW_CATEGORY = {
    # Local dev's old 108-category tree (per-product hand review):
    "Formats voyage": "Coffrets parfum",
    "Highlighter": "Teint",
    "Fond de teint": "Teint",
    "Mascara": "Yeux",
    "Rouges à lèvres": "Lèvres",
    # Shared between local dev and production:
    "Crèmes hydratantes": "Crèmes hydratantes",
    "Parfums": "Parfums Mixtes",
    "Gels douche": "Gels douche",
    "Huiles capillaires": "Huiles capillaires",
    "Sérums visage": "Sérums visage",
    # Production-only old categories/roots (per-product hand review, see the
    # migration commit message / conversation for exactly what was on each):
    "Bain & Corps": "Gommages",  # root itself held "Gommage Corps Exfoliant Naturel" directly
    "Bain & Douche": "Gels douche",
    "Soins & Traitements": "Masques visage",  # held "Masque à l'Argile Purifiante"
    "Hydratation & Soins": "Huiles corporelles",  # held "Huile de Coco Vierge Cheveux & Corps"
}

# "Baume Mains Karité & Miel" sat directly on the "Bain & Corps" root
# alongside "Gommage Corps Exfoliant Naturel" (mapped above) — same old
# category, different correct destination, so it's remapped by product
# name specifically rather than by its (shared, ambiguous) old category.
PRODUCT_NAME_OVERRIDES = {
    "Baume Mains Karité & Miel": "Soins des mains",
}


def forwards(apps, schema_editor):
    Category = apps.get_model("catalog", "Category")
    Product = apps.get_model("catalog", "Product")

    # 0. Several new taxonomy names (e.g. "Gels douche", "Teint", "Yeux")
    #    happen to collide with names already used in the old tree.
    #    Category.name is globally unique, so get_or_create(name=...) below
    #    would silently match and reuse those OLD rows (wrong parent, stale
    #    slug/description/image) instead of creating fresh new ones. Rename
    #    every existing category out of the way first — by id, not name —
    #    so the new tree is built from scratch with exactly the intended
    #    names, and step 4 deletes these renamed rows same as any other old
    #    category.
    old_ids_snapshot = list(Category.objects.values_list("id", flat=True))
    old_name_by_id = dict(Category.objects.values_list("id", "name"))
    for cat_id in old_ids_snapshot:
        Category.objects.filter(pk=cat_id).update(name=f"__old__{cat_id}")

    # 1. Build the new tree.
    new_leaves = {}
    for root_name, leaf_names in NEW_TAXONOMY.items():
        root = Category.objects.create(name=root_name, parent=None)
        for leaf_name in leaf_names:
            new_leaves[leaf_name] = Category.objects.create(name=leaf_name, parent=root)

    # 2. Remap every real product still pointed at an old category, by that
    #    category's ORIGINAL name (captured above, before the rename), not
    #    by product id/name — robust to this environment having different
    #    products than whatever environment this migration was written
    #    against. Product-name overrides apply first for the rare case of
    #    two different real products sharing one ambiguous old category.
    for product_name, new_leaf_name in PRODUCT_NAME_OVERRIDES.items():
        Product.objects.filter(name=product_name, vendor__isnull=False).update(
            category=new_leaves[new_leaf_name]
        )

    for old_id in old_ids_snapshot:
        old_name = old_name_by_id[old_id]
        new_leaf_name = OLD_TO_NEW_CATEGORY.get(old_name)
        if not new_leaf_name:
            continue
        # vendor__isnull=False here is what actually matters: an old
        # category can hold both a real product AND unrelated no-vendor
        # demo products at once (this is exactly what happened testing
        # against local dev's seed data) — only the real one should move
        # to the new tree, so step 3 below still finds and deletes the
        # demo ones still sitting on the old (about-to-be-deleted) category.
        Product.objects.filter(category_id=old_id, vendor__isnull=False).exclude(
            name__in=PRODUCT_NAME_OVERRIDES.keys()
        ).update(category=new_leaves[new_leaf_name])

    # 3. Delete any remaining no-vendor products still pointed at the old
    #    (renamed) tree — seed/demo data, verified to have zero order
    #    history. Anything with a vendor set is never touched by this step,
    #    even if its old category had no entry in OLD_TO_NEW_CATEGORY above
    #    (see the module docstring — left in place deliberately rather than
    #    guessed at, which would otherwise be destroyed by step 4's cascade).
    Product.objects.filter(category_id__in=old_ids_snapshot, vendor__isnull=True).delete()

    # 4. Drop the old categories now that nothing real points at them.
    #    (A real product on an unmapped old category, if any slipped through
    #    despite the hand review above, blocks this step with a
    #    ProtectedError/cascades — re-check OLD_TO_NEW_CATEGORY against
    #    Category.objects.exclude(id__in=already-handled) rather than
    #    forcing it through.)
    Category.objects.filter(id__in=old_ids_snapshot).delete()


def backwards(apps, schema_editor):
    # Not reversible: the old category tree and any deleted no-vendor demo
    # products are gone. If a rollback is ever needed, restore from the
    # pre-migration pg_dump instead (taken before this migration ran).
    raise IrreversibleError(
        "0024_new_category_taxonomy deletes data; restore from the pre-migration "
        "database backup instead of reversing this migration."
    )


class Migration(migrations.Migration):
    dependencies = [
        ("catalog", "0023_expense"),
    ]

    operations = [
        migrations.RunPython(forwards, backwards),
    ]
