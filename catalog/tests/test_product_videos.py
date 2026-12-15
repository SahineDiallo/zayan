"""Liens TikTok des produits : l'application TikTok partage des liens courts
(vt.tiktok.com/…) ou un texte qui contient le lien. La fiche produit a besoin
du lien complet, qui porte le numéro de la vidéo (…/video/<id>)."""
from io import StringIO
from unittest.mock import MagicMock, patch

import requests
from django.core.management import call_command
from django.test import SimpleTestCase
from rest_framework.test import APITestCase

from catalog.models import ProductVideo
from catalog.services.tiktok import TikTokLinkError, normalize_tiktok_url
from .factories import make_product, make_vendor, make_vendor_owner

FULL = "https://www.tiktok.com/@boutique/video/7679949868126735623"
GET = "catalog.services.tiktok.requests.get"


def _redirect(location):
    response = MagicMock(status_code=301, headers={"Location": location})
    return response


class NormalizeTikTokUrlTests(SimpleTestCase):
    def test_full_link_loses_its_tracking_parameters(self):
        self.assertEqual(normalize_tiktok_url(FULL + "?is_from_webapp=1&sender_device=pc"), FULL)
        self.assertEqual(normalize_tiktok_url("https://m.tiktok.com/@boutique/video/7679949868126735623"), FULL)

    def test_link_is_found_inside_shared_text(self):
        text = f"Regardez notre nouveau sérum ! {FULL}?_r=1 #beauté"
        self.assertEqual(normalize_tiktok_url(text), FULL)
        self.assertEqual(normalize_tiktok_url("www.tiktok.com/@boutique/video/7679949868126735623"), FULL)

    def test_short_link_is_followed_to_the_full_link(self):
        with patch(GET, return_value=_redirect(FULL + "?_r=1&_t=abc")) as get:
            self.assertEqual(normalize_tiktok_url("https://vt.tiktok.com/ZSGrQLokg/"), FULL)
        self.assertEqual(get.call_args.args[0], "https://vt.tiktok.com/ZSGrQLokg/")
        self.assertFalse(get.call_args.kwargs["allow_redirects"])

    def test_unreachable_short_link_gives_a_clear_error(self):
        with patch(GET, side_effect=requests.ConnectionError("hors ligne")):
            with self.assertRaisesMessage(TikTokLinkError, "Impossible d’ouvrir ce lien TikTok"):
                normalize_tiktok_url("https://vm.tiktok.com/ZMabc123/")

    def test_other_sites_and_non_video_links_are_refused(self):
        for value in ("https://evil.example/?u=tiktok.com/video/1", "https://www.tiktok.com/@boutique", "bonjour"):
            with self.subTest(value=value), self.assertRaises(TikTokLinkError):
                normalize_tiktok_url(value)


class ProductVideoAPITests(APITestCase):
    def setUp(self):
        self.vendor = make_vendor()
        self.client.force_authenticate(make_vendor_owner(self.vendor))
        self.product = make_product(self.vendor)

    def add(self, url, position=0):
        return self.client.post("/api/product-videos/", {
            "product_pkId": str(self.product.id), "tiktok_url": url, "position": position,
        }, format="json")

    def test_short_link_is_saved_as_the_full_link(self):
        with patch(GET, return_value=_redirect(FULL)):
            r = self.add("https://vt.tiktok.com/ZSGrQLokg/")
        self.assertEqual(r.status_code, 201, r.content)
        self.assertEqual(ProductVideo.objects.get().tiktok_url, FULL)

    def test_same_video_twice_is_refused(self):
        self.add(FULL)
        r = self.add(FULL + "?lang=fr")
        self.assertEqual(r.status_code, 400)
        self.assertIn("déjà", str(r.data))
        self.assertEqual(ProductVideo.objects.count(), 1)

    def test_new_video_goes_last_whatever_position_is_sent(self):
        first = self.add(FULL).data["pkId"]
        self.add("https://www.tiktok.com/@boutique/video/111").data["pkId"]
        ProductVideo.objects.filter(pk=first).delete()
        r = self.add("https://www.tiktok.com/@boutique/video/222", position=0)
        positions = list(ProductVideo.objects.order_by("position").values_list("position", flat=True))
        self.assertEqual(len(set(positions)), 2, positions)  # plus de doublon de position
        self.assertEqual(r.data["position"], max(positions))


class ResolveStoredLinksCommandTests(APITestCase):
    def test_stored_short_links_are_resolved(self):
        product = make_product(make_vendor())
        short = ProductVideo.objects.create(product=product, tiktok_url="https://vt.tiktok.com/ZSGrQLokg/")
        broken = ProductVideo.objects.create(product=product, tiktok_url="https://vm.tiktok.com/ZMmort/")
        full = ProductVideo.objects.create(product=product, tiktok_url=FULL.replace("767", "999"))

        def fake_get(url, **kwargs):
            if "ZMmort" in url:
                raise requests.ConnectionError("lien mort")
            return _redirect(FULL)

        out = StringIO()
        with patch(GET, side_effect=fake_get):
            call_command("resoudre_liens_tiktok", stdout=out)
        for video in (short, broken, full):
            video.refresh_from_db()
        self.assertEqual(short.tiktok_url, FULL)
        self.assertEqual(broken.tiktok_url, "https://vm.tiktok.com/ZMmort/")  # laissé tel quel, signalé
        self.assertIn("ZMmort", out.getvalue())
        self.assertEqual(full.tiktok_url, FULL.replace("767", "999"))
