"""Retour de Wave après le paiement : vers le site de la boutique quand la
commande y a été passée, sinon vers la marketplace.

Le site d'une boutique ({slug}.zayan-sn.com) envoie son slug avec la demande
de paiement. Le serveur ne s'en sert que si toute la commande est chez cette
boutique : le slug ne fait que choisir parmi les boutiques de la commande.
"""
from unittest.mock import patch

from django.test import Client, TestCase, override_settings

from catalog.models import PaymentStatus
from .factories import make_order, make_product, make_user, make_vendor


@override_settings(FRONTEND_URL="https://zayan-sn.com")
@patch("catalog.services.wave.create_checkout_session",
       return_value={"id": "cos-1", "wave_launch_url": "https://wave.example/x"})
class WaveCheckoutReturnSiteTests(TestCase):
    URL = "/api/checkout/wave/"

    def setUp(self):
        self.awa = make_vendor(name="Awa Beauté")
        self.glow = make_vendor(name="Glow Shop")
        self.awa_product = make_product(self.awa)
        self.glow_product = make_product(self.glow)

    def pay(self, order, **extra):
        r = self.client.post(
            self.URL, data={"order_number": order.order_number, **extra}, content_type="application/json",
        )
        self.assertEqual(r.status_code, 200, r.content)

    def urls(self, mock_create):
        kwargs = mock_create.call_args.kwargs
        return kwargs["success_url"], kwargs["error_url"]

    def order(self, *products):
        return make_order(
            vendors_products=[(p, 1) for p in products], payment_status=PaymentStatus.PENDING, wave_session="",
        )

    def test_marketplace_order_returns_to_the_marketplace(self, mock_create):
        order = self.order(self.awa_product)
        self.pay(order)
        success, error = self.urls(mock_create)
        self.assertEqual(success, f"https://zayan-sn.com/commande/succes?order_number={order.order_number}&wave=ok")
        self.assertEqual(error, f"https://zayan-sn.com/commande/succes?order_number={order.order_number}&wave=err")

    def test_shop_order_returns_to_the_shop_site(self, mock_create):
        order = self.order(self.awa_product)
        self.pay(order, boutique=self.awa.slug)
        success, error = self.urls(mock_create)
        self.assertEqual(
            success,
            f"https://zayan-sn.com/boutiques/{self.awa.slug}/commande/succes?order_number={order.order_number}&wave=ok",
        )
        self.assertTrue(error.startswith(f"https://zayan-sn.com/boutiques/{self.awa.slug}/commande/succes?"))

    def test_shop_that_is_not_the_order_s_returns_to_the_marketplace(self, mock_create):
        order = self.order(self.awa_product)
        self.pay(order, boutique=self.glow.slug)
        self.assertTrue(self.urls(mock_create)[0].startswith("https://zayan-sn.com/commande/succes?"))

    def test_order_with_several_shops_returns_to_the_marketplace(self, mock_create):
        order = self.order(self.awa_product, self.glow_product)
        self.pay(order, boutique=self.awa.slug)
        self.assertTrue(self.urls(mock_create)[0].startswith("https://zayan-sn.com/commande/succes?"))

    def test_unexpected_value_is_ignored(self, mock_create):
        order = self.order(self.awa_product)
        self.pay(order, boutique="//autre-site.com")
        self.assertTrue(self.urls(mock_create)[0].startswith("https://zayan-sn.com/commande/succes?"))


@patch("catalog.services.wave.create_checkout_session",
       return_value={"id": "cos-1", "wave_launch_url": "https://wave.example/x"})
class ShopSiteCsrfTests(TestCase):
    """Un client connecté à zayan-sn.com paie depuis le site d'une boutique :
    sa session accompagne la requête, Django vérifie donc le jeton CSRF et
    l'origine (CSRF_TRUSTED_ORIGINS accepte les sous-domaines)."""

    def setUp(self):
        vendor = make_vendor(name="Awa Beauté")
        self.order = make_order(
            vendors_products=[(make_product(vendor), 1)], payment_status=PaymentStatus.PENDING, wave_session="",
        )
        self.client = Client(enforce_csrf_checks=True)
        self.client.force_login(make_user())
        self.token = self.client.get("/api/accounts/csrf/").json()["csrfToken"]

    def pay_from(self, origin):
        return self.client.post(
            "/api/checkout/wave/", data={"order_number": self.order.order_number},
            content_type="application/json", HTTP_ORIGIN=origin, HTTP_X_CSRFTOKEN=self.token,
        )

    def test_shop_subdomain_is_trusted(self, mock_create):
        self.assertEqual(self.pay_from("https://awa-beaute.zayan-sn.com").status_code, 200)

    def test_other_site_is_refused(self, mock_create):
        self.assertEqual(self.pay_from("https://zayan-sn.com.autre-site.com").status_code, 403)
