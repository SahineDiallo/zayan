"""Import de produits : la ligne des titres n'est pas toujours la première.

Un fichier Excel soigné commence souvent par un titre (« CATALOGUE DES
PRODUITS »), un sous-titre et une ligne vide ; les vrais titres de colonnes
viennent ensuite. L'import doit les trouver et ignorer les lignes vides.
"""
import csv
import io

import openpyxl
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import SimpleTestCase

from catalog.services.import_products import guess_mapping, parse_uploaded_file

ROWS = [
    ["CATALOGUE DES PRODUITS", None, None, None],
    ["Produits cosmétiques et naturels • Prix en FCFA • Références 4 à 12", None, None, None],
    [None, None, None, None],
    ["Réf.", "Nom du produit", "Catégorie", "Prix (FCFA)"],
    [4, "Huile parfumée musc blanc, 30 ml", "Huiles parfumées", 5000],
    [None, None, None, None],
    [5, "Sérum éclat à l’hibiscus, 30 ml", "Sérums visage", 9500],
]
HEADERS = ["Réf.", "Nom du produit", "Catégorie", "Prix (FCFA)"]


def xlsx_file():
    workbook = openpyxl.Workbook()
    for row in ROWS:
        workbook.active.append(row)
    buffer = io.BytesIO()
    workbook.save(buffer)
    return SimpleUploadedFile("catalogue.xlsx", buffer.getvalue())


def csv_file():
    buffer = io.StringIO()
    csv.writer(buffer).writerows([["" if c is None else c for c in row] for row in ROWS])
    return SimpleUploadedFile("catalogue.csv", buffer.getvalue().encode("utf-8"))


class LigneDesTitresTests(SimpleTestCase):
    def check(self, uploaded):
        headers, rows = parse_uploaded_file(uploaded)
        self.assertEqual(headers, HEADERS)
        self.assertEqual([row[1] for row in rows], ["Huile parfumée musc blanc, 30 ml", "Sérum éclat à l’hibiscus, 30 ml"])
        mapping = guess_mapping(headers)
        self.assertEqual((mapping["Nom du produit"], mapping["Prix (FCFA)"], mapping["Catégorie"]), ("name", "price", "category"))

    def test_excel_avec_titre_et_sous_titre(self):
        self.check(xlsx_file())

    def test_csv_avec_titre_et_sous_titre(self):
        self.check(csv_file())

    def test_fichier_simple_inchange(self):
        workbook = openpyxl.Workbook()
        workbook.active.append(["Nom", "Prix"])
        workbook.active.append(["Savon noir", 2500])
        buffer = io.BytesIO()
        workbook.save(buffer)
        headers, rows = parse_uploaded_file(SimpleUploadedFile("simple.xlsx", buffer.getvalue()))
        self.assertEqual((headers, rows), (["Nom", "Prix"], [["Savon noir", "2500"]]))
