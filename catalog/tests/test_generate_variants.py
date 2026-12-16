"""Génération des variantes d'un produit (contenance, taille, couleur…).

Les nouvelles variantes reprennent le prix du produit au lieu de 0 F : sinon
le site de la boutique affiche « 0 F » dès la génération. La version unique
du produit devient la première variante au lieu de rester à part : sinon les
clients la voient sous le nom « Options : <référence> »."""
from decimal import Decimal

from rest_framework.test import APITestCase

from catalog.models import ProductAttribute, ProductAttributeValue
from catalog.tests.factories import make_product, make_vendor, make_vendor_owner


class GenerateVariantsTests(APITestCase):
    def setUp(self):
        self.vendor = make_vendor()
        self.client.force_authenticate(make_vendor_owner(self.vendor))
        self.product = make_product(self.vendor, price="15000", promo="12000", stock=7)
        contenance = ProductAttribute.objects.create(name="Contenance essai")
        # Créées dans l'ordre inverse de l'alphabet : l'ordre choisi par le
        # vendeur doit compter, pas celui de la base.
        self.v50 = ProductAttributeValue.objects.create(attribute=contenance, value="50 ml")
        self.v100 = ProductAttributeValue.objects.create(attribute=contenance, value="100 ml")

    def _generate(self, *values):
        return self.client.post(
            f"/api/products/{self.product.slug}/generate_variants/",
            {"attribute_value_ids": [[str(v.id) for v in values]]},
            format="json",
        )

    def test_new_variants_take_the_product_price(self):
        r = self._generate(self.v50, self.v100)
        self.assertEqual(r.status_code, 200, r.content)
        variant = self.product.variants.get(attribute_values=self.v100)
        self.assertEqual(variant.price, Decimal("15000"))
        self.assertEqual(variant.promo_price, Decimal("12000"))
        self.assertEqual(variant.stock, 0)

    def test_single_version_becomes_the_first_variant(self):
        original = self.product.variants.get()
        r = self._generate(self.v50, self.v100)
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.data["created"], 2)
        self.assertEqual(self.product.variants.count(), 2)
        original.refresh_from_db()
        self.assertEqual(list(original.attribute_values.all()), [self.v50])
        self.assertEqual(original.stock, 7)
        self.assertFalse(self.product.variants.filter(attribute_values__isnull=True).exists())

    def test_generating_again_skips_existing_combinations(self):
        self._generate(self.v50)
        r = self._generate(self.v50, self.v100)
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.data["created"], 1)
        self.assertEqual(self.product.variants.count(), 2)
