"""Les événements des commandes et du stock créent les notifications de l'espace (cloche et push)."""
from io import StringIO
from unittest import mock

from django.core.management import call_command
from rest_framework.test import APITestCase

from catalog.models import ClaimReason, OrderStatus, PaymentMethod, PaymentStatus
from catalog.tests.factories import make_order, make_product, make_vendor, make_vendor_owner
from catalog.wave_views import _notify_paid
from vendors.models import VendorNotification, VendorNotificationKind


def notifications(kind):
    return VendorNotification.objects.filter(kind=kind).order_by("vendor__name")


@mock.patch("catalog.views.whatsapp_service")
@mock.patch("catalog.wave_views.whatsapp_service")
@mock.patch("catalog.refund_views.whatsapp_service")
class NotificationEventTests(APITestCase):
    def setUp(self):
        self.awa = make_vendor(name="A Boutique Awa")
        self.binta = make_vendor(name="B Boutique Binta")
        self.owner = make_vendor_owner(self.awa)
        self.parfum = make_product(self.awa, price="12000")
        self.savon = make_product(self.binta, price="3000")

    def item(self, product, quantity):
        variant = product.variants.first()
        return {"product_id": str(product.id), "variant_id": str(variant.id), "quantity": quantity,
                "price": str(variant.price)}

    def test_commande_a_la_livraison_notifie_chaque_boutique_avec_sa_part(self, *_):
        r = self.client.post("/api/orders/", {
            "customer_name": "Aminata Ndiaye", "customer_phone": "770000000", "payment_method": "CASH",
            "items": [self.item(self.parfum, 2), self.item(self.savon, 1)],
        }, format="json")
        self.assertEqual(r.status_code, 201, r.content)
        number = r.data["order_number"]
        awa, binta = notifications(VendorNotificationKind.ORDER_NEW)
        self.assertEqual((awa.vendor, binta.vendor), (self.awa, self.binta))
        self.assertEqual(awa.title, f"Nouvelle commande #{number}")
        self.assertEqual(awa.body, "Aminata · 2 articles · 24 000 FCFA")
        self.assertEqual(binta.body, "Aminata · 1 article · 3 000 FCFA")
        self.assertEqual(awa.url, "/vendeur/commandes")

    def test_erreur_de_notification_ne_bloque_pas_la_commande(self, *_):
        with mock.patch("catalog.services.vendor_notifications._first_name", side_effect=RuntimeError("panne")), \
                self.assertLogs("catalog.services.vendor_notifications", level="ERROR"):
            r = self.client.post("/api/orders/", {
                "customer_name": "Aminata Ndiaye", "customer_phone": "770000000", "payment_method": "CASH",
                "items": [self.item(self.parfum, 1)],
            }, format="json")
        self.assertEqual(r.status_code, 201, r.content)

    def test_commande_wave_notifiee_au_paiement_une_seule_fois(self, *_):
        order = make_order(vendors_products=[(self.parfum, 1)])
        _notify_paid(order.id)
        _notify_paid(order.id)  # webhook rejoué
        self.assertEqual(notifications(VendorNotificationKind.ORDER_NEW).count(), 1)

    def test_annulation_par_le_client(self, *_):
        order = make_order(vendors_products=[(self.parfum, 1), (self.savon, 1)],
                           payment_status=PaymentStatus.PENDING, payment_method=PaymentMethod.CASH,
                           status=OrderStatus.PENDING)
        r = self.client.post(f"/api/orders/{order.order_number}/cancel/", {"reason": "Je me suis trompée"},
                             format="json")
        self.assertEqual(r.status_code, 200, r.content)
        cancelled = notifications(VendorNotificationKind.ORDER_CANCELLED)
        self.assertEqual(cancelled.count(), 2)
        self.assertEqual(cancelled[0].title, f"Commande #{order.order_number} annulée par le client")
        self.assertEqual(cancelled[0].body, "Je me suis trompée")

    def test_reclamation_du_client(self, *_):
        order = make_order(vendors_products=[(self.parfum, 1)])
        reason = ClaimReason.values[0]
        r = self.client.post(f"/api/orders/{order.order_number}/claim/", {"reason": reason}, format="json")
        self.assertEqual(r.status_code, 201, r.content)
        claim = notifications(VendorNotificationKind.CLAIM_OPENED).get()
        self.assertEqual(claim.title, f"Réclamation sur la commande #{order.order_number}")
        self.assertEqual(claim.body, ClaimReason(reason).label)

    def test_reclamation_ouverte_par_la_boutique_pas_notifiee(self, *_):
        order = make_order(vendors_products=[(self.parfum, 1)])
        self.client.force_authenticate(self.owner)
        r = self.client.post(f"/api/orders/{order.order_number}/claim/", {"reason": ClaimReason.values[0]},
                             format="json")
        self.assertEqual(r.status_code, 201, r.content)
        self.assertFalse(notifications(VendorNotificationKind.CLAIM_OPENED).exists())


@mock.patch("catalog.management.commands.check_low_stock.whatsapp_service")
class LowStockNotificationTests(APITestCase):
    def test_stock_bas_meme_sans_whatsapp_et_pas_deux_fois(self, whatsapp):
        vendor = make_vendor()
        for name in ("Huile de karité", "Savon noir", "Bissap séché", "Encens"):
            make_product(vendor, name=name, stock=2)
        call_command("check_low_stock", stdout=StringIO())
        call_command("check_low_stock", stdout=StringIO())
        low = notifications(VendorNotificationKind.LOW_STOCK).get()
        self.assertEqual(low.vendor, vendor)
        self.assertEqual(low.title, "Stock bas : 4 articles")
        self.assertTrue(low.body.endswith(" et 1 autre"), low.body)
        self.assertEqual(low.url, "/vendeur/inventaire")
        whatsapp.notify_low_stock.assert_not_called()  # pas de numéro WhatsApp
