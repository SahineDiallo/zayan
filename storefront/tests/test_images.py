from unittest import mock

from django.core.files.uploadedfile import SimpleUploadedFile
from PIL import Image
from rest_framework.test import APIClient

from catalog.tests.factories import make_vendor, make_vendor_owner
from storefront.models import StorefrontImage, StorefrontPage
from storefront.tests.helpers import StorefrontTestCase, full_document, make_image, upload

IMAGES = "/api/storefront/images/"


class StorefrontImageTests(StorefrontTestCase):
    def setUp(self):
        self.vendor = make_vendor()
        self.client = APIClient()
        self.client.force_authenticate(make_vendor_owner(self.vendor))

    def send(self, file):
        return self.client.post(IMAGES, {"vendor": str(self.vendor.id), "image": file}, format="multipart")

    def delete(self, image):
        return self.client.delete(f"{IMAGES}{image.id}/?vendor={self.vendor.id}")

    def test_envoi_jpeg_garde_les_dimensions(self):
        r = self.send(upload("photo.jpg", "JPEG", (64, 48)))
        self.assertEqual(r.status_code, 201, r.content)
        body = r.json()
        self.assertEqual((body["width"], body["height"]), (64, 48))
        self.assertTrue(body["url"])
        self.assertTrue(StorefrontImage.objects.filter(vendor=self.vendor, pk=body["id"]).exists())

    def test_image_trop_lourde_400(self):
        big = SimpleUploadedFile("big.jpg", b"0" * (5 * 1024 * 1024 + 1), content_type="image/jpeg")
        r = self.send(big)
        self.assertEqual(r.status_code, 400, r.content)
        self.assertIn("5 Mo", r.json()["detail"])

    def test_image_trop_grande_en_pixels_400(self):
        # Entre une et deux fois la limite, Pillow avertit sans refuser : la vue doit refuser elle-même.
        with mock.patch.object(Image, "MAX_IMAGE_PIXELS", 1000):
            r = self.send(upload("immense.png", "PNG", (40, 30)))
        self.assertEqual(r.status_code, 400, r.content)
        self.assertFalse(StorefrontImage.objects.filter(vendor=self.vendor).exists())

    def test_faux_png_400(self):
        fake = SimpleUploadedFile("photo.png", b"ceci n'est pas une image", content_type="image/png")
        self.assertEqual(self.send(fake).status_code, 400)

    def test_gif_400(self):
        self.assertEqual(self.send(upload("anim.gif", "GIF")).status_code, 400)

    def test_reduite_par_la_compression_du_projet(self):
        r = self.send(upload("large.png", "PNG", (2600, 100)))
        self.assertEqual(r.status_code, 201, r.content)
        self.assertLessEqual(r.json()["width"], 2000)

    def test_suppression_image_utilisee_dans_le_brouillon_409(self):
        doc = full_document(self.vendor)
        image = StorefrontImage.objects.get(pk=doc["sections"][0]["settings"]["slides"][0]["image"]["id"])
        StorefrontPage.objects.create(vendor=self.vendor, draft=doc)
        r = self.delete(image)
        self.assertEqual(r.status_code, 409, r.content)
        self.assertEqual(r.json()["code"], "image_in_use")

    def test_suppression_image_utilisee_dans_la_version_publiee_409(self):
        doc = full_document(self.vendor)
        image = StorefrontImage.objects.get(pk=doc["sections"][0]["settings"]["slides"][0]["image"]["id"])
        StorefrontPage.objects.create(vendor=self.vendor, draft={**doc, "sections": []}, published=doc)
        self.assertEqual(self.delete(image).status_code, 409)

    def test_suppression_image_libre_204(self):
        image = make_image(self.vendor)
        self.assertEqual(self.delete(image).status_code, 204)
        self.assertFalse(StorefrontImage.objects.filter(pk=image.pk).exists())

    def test_liste_seulement_mes_images(self):
        mine = make_image(self.vendor)
        make_image(make_vendor())
        r = self.client.get(IMAGES, {"vendor": str(self.vendor.id)})
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual([i["id"] for i in r.json()], [str(mine.id)])

    def test_supprimer_image_d_une_autre_boutique_404(self):
        foreign = make_image(make_vendor())
        self.assertEqual(self.delete(foreign).status_code, 404)
