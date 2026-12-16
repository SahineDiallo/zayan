"""Famille « Épicerie bio et naturelle » et catégorie « Diffuseurs » (migration 0043).

L'épicerie (produits alimentaires) reste séparée de « Huiles & Produits
naturels », qui concerne la beauté. Les diffuseurs rejoignent les parfums.
"""
from django.test import TestCase
from django.utils.text import slugify

from catalog.models import Category

EPICERIE = [
    "Miels", "Thés & infusions", "Cafés", "Jus & sirops naturels",
    "Céréales & farines", "Épices & condiments", "Fruits secs & noix",
    "Superaliments", "Huiles alimentaires", "Confitures & pâtes à tartiner",
    "Biscuits & snacks sains", "Coffrets gourmands",
]


class EpicerieBioTests(TestCase):
    def test_la_famille_et_ses_categories(self):
        root = Category.objects.get(name="Épicerie bio et naturelle")
        self.assertIsNone(root.parent_id)
        self.assertEqual(root.level, 0)
        self.assertEqual(root.tree_path, str(root.pk))
        self.assertEqual(root.slug, slugify("Épicerie bio et naturelle"))
        self.assertEqual(sorted(root.children.values_list("name", flat=True)), sorted(EPICERIE))
        for name in EPICERIE:
            leaf = Category.objects.get(name=name)
            self.assertEqual(leaf.level, 1, name)
            self.assertEqual(leaf.tree_path, f"{root.pk}/{leaf.pk}", name)
            self.assertEqual(leaf.slug, slugify(name), name)

    def test_les_diffuseurs_rejoignent_les_parfums(self):
        parfums = Category.objects.get(name="Parfums & Fragrances")
        diffuseurs = Category.objects.get(name="Diffuseurs")
        self.assertEqual(diffuseurs.parent_id, parfums.pk)
        self.assertEqual(diffuseurs.level, 1)
        self.assertEqual(diffuseurs.tree_path, f"{parfums.tree_path}/{diffuseurs.pk}")
