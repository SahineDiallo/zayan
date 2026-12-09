"""Vignette d'un produit sans image principale : la première photo de la
galerie, et jamais l'image « par défaut » du modèle."""
from django.test import RequestFactory, TestCase

from catalog.models import ProductImage
from catalog.serializers import resolve_product_image
from catalog.tests.factories import make_product, make_vendor


class ProductImageFallbackTests(TestCase):
    def setUp(self):
        self.request = RequestFactory().get("/")
        self.product = make_product(make_vendor(), price="100")
        self.product.image = "/product-default.png"
        self.product.save()

    def test_gallery_photo_beats_default_image(self):
        ProductImage.objects.create(product=self.product, image="products/gallery/b.jpg", position=2)
        ProductImage.objects.create(product=self.product, image="products/gallery/a.jpg", position=1)
        self.assertTrue(resolve_product_image(self.product, self.request).endswith("products/gallery/a.jpg"))

    def test_real_main_image_still_wins(self):
        ProductImage.objects.create(product=self.product, image="products/gallery/a.jpg", position=1)
        self.product.image = "products/cover.jpg"
        self.product.save()
        self.assertTrue(resolve_product_image(self.product, self.request).endswith("products/cover.jpg"))

    def test_no_photo_at_all_gives_placeholder(self):
        self.assertTrue(resolve_product_image(self.product, self.request).endswith("/images/default-product.png"))
