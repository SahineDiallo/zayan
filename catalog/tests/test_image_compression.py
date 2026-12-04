import io

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase
from PIL import Image

from catalog.models import ProductImage
from catalog.tests.factories import make_category, make_product, make_vendor


def _make_upload(name="photo.jpg", size=(3000, 2000), fmt="JPEG"):
    buf = io.BytesIO()
    Image.new("RGB", size, "red").save(buf, format=fmt)
    buf.seek(0)
    return SimpleUploadedFile(name, buf.read(), content_type=f"image/{fmt.lower()}")


class ImageCompressionTests(TestCase):
    def setUp(self):
        self.vendor = make_vendor()
        self.category = make_category()
        self.product = make_product(vendor=self.vendor, category=self.category)

    def test_uploaded_image_is_resized_and_converted_to_webp(self):
        upload = _make_upload(size=(3000, 2000))
        pi = ProductImage.objects.create(product=self.product, image=upload)

        self.assertTrue(pi.image.name.endswith(".webp"))
        with Image.open(pi.image.path) as img:
            self.assertLessEqual(max(img.size), 2000)
            self.assertEqual(img.format, "WEBP")

    def test_small_image_is_not_upscaled(self):
        upload = _make_upload(name="small.jpg", size=(200, 150))
        pi = ProductImage.objects.create(product=self.product, image=upload)

        with Image.open(pi.image.path) as img:
            self.assertEqual(img.size, (200, 150))

    def test_resaving_existing_record_does_not_reprocess_or_crash(self):
        upload = _make_upload()
        pi = ProductImage.objects.create(product=self.product, image=upload)
        original_name = pi.image.name

        pi.save()  # re-save with no new file assigned

        pi.refresh_from_db()
        self.assertEqual(pi.image.name, original_name)

    def test_product_with_default_placeholder_image_saves_without_error(self):
        # Product.image defaults to "/product-default.png", a non-storage path —
        # saving a product that never got a real image must not crash.
        product = make_product(vendor=self.vendor, category=self.category)
        product.name = "renamed"
        product.save()  # should not raise
        self.assertIn("product-default", product.image.name)
