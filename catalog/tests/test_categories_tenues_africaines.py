"""Famille « Tenues africaines » (migration 0042).

Quatre catégories créées par 0041 sous « Mode et vêtements » (grands
boubous, kaftans, tissus wax, bazin) rejoignent cette famille ; les autres
sont nouvelles. Même forme que les autres familles (deux niveaux).
"""
from importlib import import_module

from django.apps import apps
from django.test import TestCase
from django.utils.text import slugify

from catalog.models import Category

migration = import_module("catalog.migrations.0042_tenues_africaines")

TENUES = [
    "Tailles basses", "Ndokettes", "Robes africaines",
    "Costumes africains", "Kaftans", "Sabadors", "Djellabas",
    "Grands boubous", "Tenues africaines enfant",
    "Tissus wax", "Bazin", "Pagnes tissés", "Babouches",
]


class TenuesAfricainesTests(TestCase):
    def test_la_famille_et_ses_categories(self):
        root = Category.objects.get(name="Tenues africaines")
        self.assertIsNone(root.parent_id)
        self.assertEqual(root.level, 0)
        self.assertEqual(root.tree_path, str(root.pk))
        self.assertEqual(root.slug, slugify("Tenues africaines"))
        self.assertEqual(sorted(root.children.values_list("name", flat=True)), sorted(TENUES))
        for name in TENUES:
            leaf = Category.objects.get(name=name)
            self.assertEqual(leaf.level, 1, name)
            self.assertEqual(leaf.tree_path, f"{root.pk}/{leaf.pk}", name)
            self.assertEqual(leaf.slug, slugify(name), name)

    def test_mode_et_vetements_garde_le_reste(self):
        mode = Category.objects.get(name="Mode et vêtements")
        names = set(mode.children.values_list("name", flat=True))
        self.assertEqual(len(names), 16)
        self.assertTrue({"Robes", "Chemises", "Baskets", "Vêtements garçon"} <= names)
        self.assertFalse({"Grands boubous", "Kaftans", "Tissus wax", "Bazin"} & names)

    def test_rejouer_la_migration_ne_change_rien(self):
        before = sorted(Category.objects.values_list("name", "parent_id", "tree_path"))
        migration.forwards(apps, None)
        self.assertEqual(sorted(Category.objects.values_list("name", "parent_id", "tree_path")), before)

    def test_une_categorie_rangee_ailleurs_par_l_administration_reste_en_place(self):
        kaftans = Category.objects.get(name="Kaftans")
        mode = Category.objects.get(name="Mode et vêtements")
        Category.objects.filter(pk=kaftans.pk).update(parent=mode, tree_path=f"{mode.pk}/{kaftans.pk}")
        other = Category.objects.get(name="Maquillage")
        Category.objects.filter(name="Bazin").update(parent=other, tree_path="garde")
        migration.forwards(apps, None)
        # Revenu sous Mode (comme créé par 0041) : déplacé de nouveau.
        self.assertEqual(Category.objects.get(name="Kaftans").parent.name, "Tenues africaines")
        # Rangé ailleurs à la main : laissé tel quel.
        bazin = Category.objects.get(name="Bazin")
        self.assertEqual(bazin.parent_id, other.pk)
        self.assertEqual(bazin.tree_path, "garde")
