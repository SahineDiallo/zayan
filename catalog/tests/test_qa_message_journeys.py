"""QA des messages WhatsApp, parcours complets : qui reçoit quoi, combien de
fois, avec quels montants — et les cas limites (doublons, plusieurs
boutiques, livraison à discuter, numéros mal écrits, versement en échec,
cliente qui répond au numéro automatique)."""
from datetime import timedelta
from decimal import Decimal
from io import StringIO
from unittest.mock import MagicMock, patch

from django.core.management import call_command
from django.test import TestCase
from django.utils import timezone

from catalog import wave_views
from catalog.models import (Delivery, Driver, OrderStatus, PaymentMethod, PaymentStatus,
                            SettlementStatus, VendorQuartierDefault, VendorSettlement,
                            WhatsAppInboundEvent)
from catalog.services import delivery as delivery_svc
from catalog.services import settlement, wave
from catalog.services.whatsapp import normalize_senegal_phone, whatsapp_service
from catalog.tests.factories import make_order, make_product, make_vendor

CLIENT = "770000000"          # numéro de make_order
PAID = {"payment_status": "succeeded", "checkout_status": "complete", "transaction_id": "T1"}
PAYOUT_OK = {"id": "pt-1", "status": "succeeded", "fee": "10"}


class Inbox:
    """Capture tous les WhatsApp envoyés : [(numéro, texte)]."""

    def __init__(self, test):
        self.sent = []
        post = MagicMock(side_effect=lambda url, json, **kw: self.sent.append((json["to"], json["text"])) or MagicMock(status_code=200))
        for p in (patch("catalog.services.whatsapp.requests.post", post),
                  patch.object(whatsapp_service, "api_key", "k")):
            p.start()
            test.addCleanup(p.stop)

    def to(self, local):
        return [t for n, t in self.sent if n == normalize_senegal_phone(local)]

    def titles(self, local):
        return [t.splitlines()[0] for t in self.to(local)]


class Journeys(TestCase):
    def setUp(self):
        self.inbox = Inbox(self)
        # tâches de fond exécutées tout de suite (sinon threads « daemon »)
        p = patch.object(wave_views, "_fire_async", lambda fn, *a: wave_views._safe(fn, *a))
        p.start(); self.addCleanup(p.stop)
        self.shop = make_vendor("Zayden", wave_number="771111111")
        self.shop.whatsapp_number = "771111111"; self.shop.save()
        self.product = make_product(self.shop, price="100", stock=5)
        self.driver = Driver.objects.create(vendor=self.shop, name="Thiam", phone="776807062")
        VendorQuartierDefault.objects.create(vendor=self.shop, quartier="Plateau", driver=self.driver)

    def _wave_order(self, products=None, shipping="1000", tbd=False, phone=CLIENT):
        o = make_order(vendors_products=products or [(self.product, 1)], payment_status=PaymentStatus.PENDING,
                       status=OrderStatus.PENDING, shipping_cost=shipping)
        o.shipping_quartier = "Plateau"; o.shipping_cost_tbd = tbd; o.customer_phone = phone
        o.save()
        return o

    def _pay(self, order, payout=PAYOUT_OK):
        with patch("catalog.services.wave.create_payout", return_value=payout), \
             self.captureOnCommitCallbacks(execute=True):
            wave_views._apply_checkout_result(order, {**PAID, "amount": str(wave.checkout_amounts(order.subtotal)[1])},
                                              source="webhook")
        order.refresh_from_db()

    # ── 1. parcours Wave complet, une boutique ───────────────────────────
    def test_wave_journey_each_person_gets_the_right_messages_once(self):
        o = self._wave_order()
        self._pay(o)
        client = "\n".join(self.inbox.to(CLIENT))
        self.assertIn("Payé sur Wave : 101 FCFA", client)
        self.assertIn("Zayden a bien reçu votre paiement de 100 FCFA", client)
        self.assertIn("À remettre au livreur : 1 000 FCFA", client)   # livraison seule, produits payés
        self.assertNotIn("Répondez", client)
        self.assertEqual(sorted(self.inbox.titles(CLIENT)), sorted([
            "✅ *Commande confirmée*", "🛵 *Votre livreur*", "✅ *Paiement transmis à la boutique*"]))
        self.assertEqual(sorted(self.inbox.titles("771111111")), sorted(["🎉 *NOUVELLE COMMANDE*", "💰 *Paiement reçu*"]))
        driver = self.inbox.to("776807062")
        self.assertEqual(len(driver), 1)
        self.assertIn("À encaisser : 1 000 FCFA", driver[0])
        self.assertNotIn("\n\n\n", driver[0])

    def test_second_webhook_and_cron_sweeps_send_nothing_more(self):
        o = self._wave_order()
        self._pay(o)
        before = len(self.inbox.sent)
        self._pay(o)
        with patch("catalog.services.wave.create_payout", return_value=PAYOUT_OK) as payout:
            call_command("auto_settle_orders", stdout=StringIO())
        payout.assert_not_called()
        self.assertEqual(len(self.inbox.sent), before)

    # ── 2. versements : en cours, échoué ─────────────────────────────────
    def test_payout_processing_then_succeeded_notifies_once(self):
        o = self._wave_order()
        self._pay(o, payout={"id": "pt-1", "status": "processing"})
        self.assertNotIn("✅ *Paiement transmis à la boutique*", self.inbox.titles(CLIENT))
        s = VendorSettlement.objects.get(order=o)
        with patch("catalog.services.wave.get_payout", return_value=PAYOUT_OK):
            settlement.poll_settlement(s)
            s.refresh_from_db()
            settlement.poll_settlement(s)
        self.assertEqual(self.inbox.titles(CLIENT).count("✅ *Paiement transmis à la boutique*"), 1)
        self.assertEqual(self.inbox.titles("771111111").count("💰 *Paiement reçu*"), 1)

    def test_concurrent_success_results_notify_once(self):
        o = self._wave_order()
        self._pay(o, payout={"id": "pt-1", "status": "processing"})
        a = VendorSettlement.objects.get(order=o)
        b = VendorSettlement.objects.get(order=o)          # deux copies « en même temps »
        settlement._apply_payout_result(a, PAYOUT_OK)
        settlement._apply_payout_result(b, PAYOUT_OK)
        self.assertEqual(self.inbox.titles(CLIENT).count("✅ *Paiement transmis à la boutique*"), 1)

    def test_failed_payout_tells_the_customer_nothing(self):
        o = self._wave_order()
        with patch("catalog.services.settlement._alert"):
            self._pay(o, payout={"id": "pt-1", "payout_error": {"error_code": "recipient-limit"}})
        self.assertNotIn("✅ *Paiement transmis à la boutique*", self.inbox.titles(CLIENT))
        self.assertNotIn("💰 *Paiement reçu*", self.inbox.titles("771111111"))

    # ── 3. plusieurs boutiques ───────────────────────────────────────────
    def _second_shop(self):
        other = make_vendor("Karité Shop", wave_number="772222222")
        other.whatsapp_number = "772222222"; other.save()
        d2 = Driver.objects.create(vendor=other, name="Fall", phone="778888888")
        VendorQuartierDefault.objects.create(vendor=other, quartier="Plateau", driver=d2)
        return other, make_product(other, price="2000")

    def test_multi_shop_cash_order_each_driver_collects_only_his_share(self):
        other, p2 = self._second_shop()
        o = make_order(vendors_products=[(self.product, 1), (p2, 1)], payment_method=PaymentMethod.CASH,
                       payment_status=PaymentStatus.PENDING, status=OrderStatus.PENDING, shipping_cost="1000")
        o.shipping_quartier = "Plateau"; o.save()
        delivery_svc.ensure_deliveries(o)
        self.assertIn("À encaisser : 600 FCFA (100 produits + 500 livraison)", self.inbox.to("776807062")[0])
        self.assertIn("À encaisser : 2 500 FCFA (2 000 produits + 500 livraison)", self.inbox.to("778888888")[0])
        client = self.inbox.to(CLIENT)
        self.assertEqual(len(client), 2)                  # un « arrive » par livreur, avec sa part
        self.assertTrue(any("600 FCFA" in t for t in client) and any("2 500 FCFA" in t for t in client))

    def test_multi_shop_wave_order_one_transfer_message_per_shop(self):
        other, p2 = self._second_shop()
        o = self._wave_order(products=[(self.product, 1), (p2, 1)])
        self._pay(o)
        transfers = [t for t in self.inbox.to(CLIENT) if t.startswith("✅ *Paiement transmis")]
        self.assertEqual(len(transfers), 2)
        self.assertTrue(any("Zayden a bien reçu votre paiement de 100 FCFA" in t for t in transfers))
        self.assertTrue(any("Karité Shop a bien reçu votre paiement de 2 000 FCFA" in t for t in transfers))

    # ── 4. livraison à discuter, livraison terminée ───────────────────────
    def test_tbd_shipping_never_shows_zero(self):
        o = self._wave_order(shipping="0", tbd=True)
        self._pay(o)
        everything = "\n".join(t for _n, t in self.inbox.sent)
        self.assertNotIn(" 0 FCFA", everything)
        self.assertIn("frais de livraison convenus avec le livreur", self.inbox.to("776807062")[0])

    def test_delivered_message_names_the_shop_and_its_contact(self):
        o = self._wave_order()
        self._pay(o)
        whatsapp_service.notify_delivery_completed(Delivery.objects.get(order=o))
        text = self.inbox.to(CLIENT)[-1]
        self.assertIn("Votre colis Zayden", text)
        self.assertIn("wa.me/221771111111", text)

    # ── 5. données incomplètes ───────────────────────────────────────────
    def test_phone_formats(self):
        for raw in ("770000000", "+221 77 000 00 00", "00221770000000", "77-000-00-00", "221770000000"):
            self.assertEqual(normalize_senegal_phone(raw), "221770000000", raw)
        for raw in ("", None, "123", "+33612345678"):
            self.assertIsNone(normalize_senegal_phone(raw), raw)

    def test_shop_without_whatsapp_still_informs_customer(self):
        self.shop.whatsapp_number = ""; self.shop.save()
        o = self._wave_order()
        self._pay(o)
        self.assertIn("✅ *Paiement transmis à la boutique*", self.inbox.titles(CLIENT))
        self.assertEqual(self.inbox.titles("771111111"), [])

    def test_customer_without_phone_does_not_break_payment(self):
        o = self._wave_order(phone="")
        self._pay(o)
        self.assertEqual(o.payment_status, PaymentStatus.PAID)
        self.assertEqual(VendorSettlement.objects.get(order=o).status, SettlementStatus.PAID)

    def test_abandoned_order_cancel_sends_nothing(self):
        o = self._wave_order()
        o.__class__.objects.filter(pk=o.pk).update(created_at=timezone.now() - timedelta(hours=50))
        with patch("catalog.services.wave.get_checkout_session", return_value={"checkout_status": "expired"}):
            call_command("reconcile_wave_orders", stdout=StringIO(), stderr=StringIO())
        self.assertEqual(self.inbox.sent, [])

    def test_cancel_message_gives_shop_contact(self):
        o = self._wave_order()
        whatsapp_service.notify_order_cancelled(o, "VENDOR")
        text = self.inbox.to(CLIENT)[-1]
        self.assertIn("wa.me/221771111111", text)
        self.assertNotIn("Répondez", text)


class CustomerReplyTests(TestCase):
    """Une cliente répond au numéro automatique."""

    def setUp(self):
        self.inbox = Inbox(self)
        p = patch("catalog.whatsapp_views._fire_async", lambda fn, *a: fn(*a))
        p.start(); self.addCleanup(p.stop)
        p = patch("catalog.services.whatsapp.verify_webhook_signature", return_value=True)
        p.start(); self.addCleanup(p.stop)
        shop = make_vendor("Zayden"); shop.whatsapp_number = "771111111"; shop.save()
        self.order = make_order(vendors_products=[(make_product(shop), 1)])

    def _receive(self, msg_id, sender="221770000000@s.whatsapp.net"):
        import json
        body = {"event": "message.received", "data": {"message_id": msg_id, "from": sender, "body": "Bonjour ?"}}
        return self.client.post("/api/webhooks/sendmako/", data=json.dumps(body), content_type="application/json")

    def test_customer_gets_one_pointer_to_the_shop(self):
        r1 = self._receive("m1"); r2 = self._receive("m2")
        self.assertEqual(r1.status_code, 200, r1.content)
        replies = self.inbox.to(CLIENT)
        self.assertEqual(len(replies), 1, replies)
        self.assertIn("wa.me/221771111111", replies[0])
        self.assertIn(self.order.order_number, replies[0])

    def test_stranger_gets_no_reply(self):
        self._receive("m3", sender="221779999999")
        self.assertEqual(self.inbox.sent, [])
