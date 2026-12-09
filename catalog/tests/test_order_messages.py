"""Textes WhatsApp de la commande et de la livraison : montants justes selon
le mode de paiement, et livreur + cliente prévenus à chaque attribution."""
from decimal import Decimal
from unittest.mock import MagicMock, patch

from django.test import TestCase, override_settings

from catalog.models import (Driver, OrderStatus, PaymentMethod, PaymentStatus,
                            VendorQuartierDefault)
from catalog.services import delivery as delivery_svc
from catalog.services.whatsapp import SendmakoService, whatsapp_service
from catalog.tests.factories import make_order, make_product, make_vendor


def _texts(mock_post):
    return [c.kwargs["json"]["text"] for c in mock_post.call_args_list]


@override_settings(SENDMAKO_API_KEY="test-key")
@patch("catalog.services.whatsapp.requests.post", return_value=MagicMock(status_code=200))
class OrderMessageTests(TestCase):
    def setUp(self):
        self.service = SendmakoService()
        self.vendor = make_vendor(name="Zayden")
        self.vendor.whatsapp_number = "771111111"
        self.vendor.save()
        self.product = make_product(self.vendor, price="100", stock=5)

    def _order(self, cod=False, shipping="1000", tbd=False):
        o = make_order(
            vendors_products=[(self.product, 1)], shipping_cost=shipping,
            payment_method=PaymentMethod.CASH if cod else PaymentMethod.WAVE,
            payment_status=PaymentStatus.PENDING if cod else PaymentStatus.PAID,
        )
        o.shipping_quartier = "Plateau"
        o.notes = "Sonner deux fois"
        o.shipping_cost_tbd = tbd
        o.save()
        return o


    def test_client_cod_message_does_not_say_paid(self, post):
        self.service.notify_new_order_client(self._order(cod=True))
        text = _texts(post)[-1]
        self.assertIn("À payer à la livraison : 100 FCFA", text)
        self.assertNotIn("Payé", text)

    def test_client_wave_message_shows_amount_with_fee(self, post):
        self.service.notify_new_order_client(self._order())
        self.assertIn("Payé sur Wave : 101 FCFA (100 produits + 1 frais)", _texts(post)[-1])

    def test_vendor_message_has_quartier_payment_and_note(self, post):
        self.service.notify_new_order_vendor(self._order(cod=True), self.vendor)
        text = _texts(post)[-1]
        self.assertIn("Plateau", text)
        self.assertIn("À encaisser à la livraison", text)
        self.assertIn("Sonner deux fois", text)

    def test_vendor_paid_message_does_not_claim_zayan_delivers(self, post):
        settlement = MagicMock(vendor=self.vendor, order=self._order(), net_amount=Decimal("100"), wave_payout_id="")
        self.service.notify_vendor_paid(settlement)
        self.assertNotIn("Zayan s'est chargé", _texts(post)[-1])

    def test_cash_to_hand_over_for_cod_includes_products(self, post):
        order = self._order(cod=True)
        d = MagicMock(order=order, driver=MagicMock(name="Thiam", phone="776807062"))
        self.service.notify_delivery_assigned(d)
        self.assertIn("1,100 FCFA (100 produits + 1,000 livraison)", _texts(post)[-1])

    def test_tbd_shipping_never_says_zero(self, post):
        order = self._order(shipping="0", tbd=True)
        d = MagicMock(order=order, driver=None)
        self.service.notify_delivery_assigned(d)
        text = _texts(post)[-1]
        self.assertNotIn(" 0 FCFA", text)
        self.assertIn("convenus avec le livreur", text)

    def test_auto_assignment_notifies_driver_and_client(self, post):
        driver = Driver.objects.create(vendor=self.vendor, name="Thiam", phone="776807062")
        VendorQuartierDefault.objects.create(vendor=self.vendor, quartier="Plateau", driver=driver)
        order = self._order()
        with patch.object(whatsapp_service, "api_key", "test-key"):
            delivery_svc.ensure_deliveries(order)
        recipients = [c.kwargs["json"]["to"] for c in post.call_args_list]
        self.assertTrue(any(r.endswith("776807062") for r in recipients), recipients)
        self.assertTrue(any(r.endswith("770000000") for r in recipients), recipients)
        self.assertTrue(any("Nouvelle livraison" in t for t in _texts(post)))
