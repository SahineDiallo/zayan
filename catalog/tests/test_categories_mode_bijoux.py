"""Familles « Mode et vêtements » et « Bijoux et accessoires » (migration 0041).

La base de test est construite par les migrations : les catégories doivent
donc déjà s'y trouver, rangées comme les huit familles de beauté (deux
niveaux, chemin d'identifiants de la racine jusqu'à la catégorie).
"""
from importlib import import_module

from django.apps import apps
from django.test import TestCase
from django.utils.text import slugify

from catalog.models import Category

migration = import_module("catalog.migrations.0041_categories_mode_bijoux")


class ModeBijouxCategoriesTests(TestCase):
    def test_les_deux_familles_existent_a_la_racine(self):
        for name in ("Mode et vêtements", "Bijoux et accessoires"):
            root = Category.objects.get(name=name)
            self.assertIsNone(root.parent_id)
            self.assertEqual(root.level, 0)
            self.assertEqual(root.tree_path, str(root.pk))
            self.assertEqual(root.slug, slugify(name))
            self.assertTrue(root.is_active)

    def test_chaque_categorie_est_rangee_sous_sa_famille(self):
        moved = {"Grands boubous", "Kaftans", "Tissus wax", "Bazin"}  # voir 0042
        for family, leaves in migration.FAMILIES.items():
            root = Category.objects.get(name=family)
            for leaf_name in (name for name in leaves if name not in moved):
                leaf = Category.objects.get(name=leaf_name)
                self.assertEqual(leaf.parent_id, root.pk, leaf_name)
                self.assertEqual(leaf.level, 1)
                self.assertEqual(leaf.tree_path, f"{root.pk}/{leaf.pk}")
                self.assertEqual(leaf.slug, slugify(leaf_name))

    def test_la_liste_validee_est_complete(self):
        mode = Category.objects.get(name="Mode et vêtements")
        bijoux = Category.objects.get(name="Bijoux et accessoires")
        # 0042 déplace quatre catégories de Mode vers « Tenues africaines ».
        self.assertEqual(mode.children.count(), 16)
        self.assertEqual(bijoux.children.count(), 15)
        for name in ("Robes", "Chemises", "Chaussures homme", "Vêtements garçon"):
            self.assertEqual(Category.objects.get(name=name).parent_id, mode.pk)
        for name in ("Colliers", "Boucles d’oreilles", "Montres femme", "Sacs à main", "Lunettes de soleil"):
            self.assertEqual(Category.objects.get(name=name).parent_id, bijoux.pk)

    def test_rejouer_la_migration_ne_cree_aucun_doublon(self):
        before = Category.objects.count()
        migration.forwards(apps, None)
        self.assertEqual(Category.objects.count(), before)

    def test_une_categorie_deja_presente_ailleurs_reste_intacte(self):
        robes = Category.objects.get(name="Robes")
        other_root = Category.objects.get(name="Maquillage")
        Category.objects.filter(pk=robes.pk).update(parent=other_root, tree_path="garde")
        migration.forwards(apps, None)
        robes.refresh_from_db()
        self.assertEqual(robes.parent_id, other_root.pk)
        self.assertEqual(robes.tree_path, "garde")
        self.assertEqual(Category.objects.filter(name="Robes").count(), 1)
