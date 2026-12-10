"""catalog.services.assistant — the WhatsApp assistant's tool implementations
and the confirm/commit slot-filling flow. Claude itself is never called here
(no network): these tests exercise the tool functions and handle_message's
pending-action branch directly, the same way the real webhook -> handle_message
-> Claude tool-use loop would drive them."""
from decimal import Decimal

from unittest.mock import MagicMock, patch

from django.test import TestCase, override_settings
from django.utils import timezone

from datetime import timedelta

from catalog.models import (
    Category, GammeDeProduit, Order, OrderChannel, OrderStatus, PaymentMethod,
    Product, ProductAttribute, ProductAttributeValue, ProductVariant, WhatsAppConversation,
)
from catalog.services import assistant
from .factories import make_order, make_product, make_vendor


class ReadToolTests(TestCase):
    def setUp(self):
        self.vendor = make_vendor()

    def test_get_stock_status_lists_low_stock_only(self):
        make_product(self.vendor, name="Faible", stock=3)
        make_product(self.vendor, name="Sain", stock=50)
        result = assistant._tool_get_stock_status(self.vendor, {})
        self.assertIn("Faible", result)
        self.assertNotIn("Sain", result)

    def test_get_stock_status_empty(self):
        result = assistant._tool_get_stock_status(self.vendor, {})
        self.assertIn("Aucun", result)

    def test_get_daily_sales_counts_todays_committed_orders(self):
        product = make_product(self.vendor, price="5000")
        make_order(vendors_products=[(product, 2)], payment_method=PaymentMethod.WAVE)
        result = assistant._tool_get_daily_sales(self.vendor, {})
        self.assertIn("10 000", result.replace(" ", " "))

    def test_get_daily_sales_excludes_other_days(self):
        product = make_product(self.vendor, price="5000")
        order = make_order(vendors_products=[(product, 1)], payment_method=PaymentMethod.WAVE)
        Order.objects.filter(pk=order.pk).update(created_at=timezone.now() - timezone.timedelta(days=2))
        result = assistant._tool_get_daily_sales(self.vendor, {})
        self.assertIn("Aucune vente", result)

    def test_list_undelivered_orders_excludes_delivered(self):
        product = make_product(self.vendor, price="1000")
        make_order(vendors_products=[(product, 1)], payment_method=PaymentMethod.CASH, status=OrderStatus.DELIVERED)
        undelivered = make_order(vendors_products=[(product, 1)], payment_method=PaymentMethod.CASH, status=OrderStatus.CONFIRMED)
        result = assistant._tool_list_undelivered_orders(self.vendor, {})
        self.assertIn(undelivered.order_number, result)

    def test_find_product_matches_reworded_query(self):
        """Real bug found via live testing: the model paraphrases the
        vendor's words rather than quoting the catalog name verbatim, so a
        plain icontains substring match misses real hits."""
        make_product(self.vendor, name="Gel Douche Karité & Miel")
        found = assistant._find_product(self.vendor, "Gel de douche")
        self.assertIsNotNone(found)
        self.assertEqual(found.name, "Gel Douche Karité & Miel")

    def test_send_product_image_missing_product(self):
        result = assistant._tool_send_product_image(self.vendor, {"product": "nope"})
        self.assertIn("introuvable", result)

    def test_send_product_image_by_position(self):
        make_product(self.vendor, name="Premier")
        result = assistant._tool_send_product_image(self.vendor, {"product": "1"})
        # Product.image defaults to a placeholder, so this resolves and
        # returns a _send_image directive rather than "pas encore de photo".
        self.assertIn("_send_image", result)
        self.assertEqual(result["_send_image"]["caption"], "Premier")

    @override_settings(SITE_URL="https://api.zayan-sn.com")
    def test_send_product_image_uses_site_url_not_frontend_url(self):
        """Real bug found via live testing: Sendmako needs a publicly
        reachable absolute URL for the image, which is the backend's own
        address (SITE_URL) — using FRONTEND_URL (the Next.js app) pointed at
        the wrong server entirely and Sendmako rejected the send with a 400."""
        make_product(self.vendor, name="Parfum")
        result = assistant._tool_send_product_image(self.vendor, {"product": "Parfum"})
        self.assertTrue(result["_send_image"]["url"].startswith("https://api.zayan-sn.com/media/"))


class RegisterSaleDraftTests(TestCase):
    def setUp(self):
        self.vendor = make_vendor()
        self.product = make_product(self.vendor, name="Rouge à lèvres", price="4800", stock=10)

    def test_missing_quantity_asks(self):
        result = assistant._tool_register_sale(self.vendor, {
            "product": "Rouge à lèvres", "payment_method": "WAVE",
        })
        self.assertIn("quantité", result)

    def test_invalid_payment_method_asks(self):
        result = assistant._tool_register_sale(self.vendor, {
            "product": "Rouge à lèvres", "quantity": 2, "payment_method": "CARD",
        })
        self.assertIn("Mode de paiement invalide", result)

    def test_complete_info_returns_pending_draft(self):
        result = assistant._tool_register_sale(self.vendor, {
            "product": "Rouge à lèvres", "quantity": 2, "payment_method": "WAVE",
        })
        self.assertIn("_pending", result)
        pending = result["_pending"]
        self.assertEqual(pending["action"], "register_sale")
        self.assertEqual(pending["slots"]["quantity"], 2)
        self.assertEqual(pending["slots"]["payment_method"], "WAVE")
        self.assertIn("4 800", pending["draft"].replace(" ", " "))


class ConfirmCommitFlowTests(TestCase):
    """Exercises handle_message's pending-action branch (confirm/cancel),
    which never calls Claude — only the confirm/cancel-word check does."""

    def setUp(self):
        self.vendor = make_vendor()
        self.product = make_product(self.vendor, name="Fond de teint", price="6000", stock=10)
        self.phone = "770000001"

    def test_confirm_commits_sale_and_deducts_stock(self):
        convo = WhatsAppConversation.objects.create(
            vendor=self.vendor, phone=self.phone,
            pending_action="register_sale",
            slots={
                "product_id": str(self.product.id), "product_name": self.product.name,
                "quantity": 3, "price": "6000", "payment_method": "CASH",
            },
        )
        assistant.handle_message(self.vendor, self.phone, "oui")

        convo.refresh_from_db()
        self.assertEqual(convo.pending_action, "")
        variant = self.product.variants.first()
        variant.refresh_from_db()
        self.assertEqual(variant.stock, 7)
        order = Order.objects.filter(channel=OrderChannel.POS).first()
        self.assertIsNotNone(order)
        self.assertEqual(order.payment_method, "CASH")
        self.assertEqual(float(order.total), 18000.0)

    def test_cancel_clears_pending_without_side_effects(self):
        WhatsAppConversation.objects.create(
            vendor=self.vendor, phone=self.phone,
            pending_action="register_sale",
            slots={"product_id": str(self.product.id), "quantity": 1, "price": "6000", "payment_method": "CASH"},
        )
        assistant.handle_message(self.vendor, self.phone, "non")

        variant = self.product.variants.first()
        variant.refresh_from_db()
        self.assertEqual(variant.stock, 10)
        self.assertFalse(Order.objects.filter(channel=OrderChannel.POS).exists())

    def test_ambiguous_reply_while_pending_does_not_commit(self):
        convo = WhatsAppConversation.objects.create(
            vendor=self.vendor, phone=self.phone,
            pending_action="register_sale",
            slots={"product_id": str(self.product.id), "quantity": 1, "price": "6000", "payment_method": "CASH"},
        )
        assistant.handle_message(self.vendor, self.phone, "plutôt 2 unités")

        convo.refresh_from_db()
        self.assertEqual(convo.pending_action, "register_sale")  # unchanged
        self.assertFalse(Order.objects.filter(channel=OrderChannel.POS).exists())

    def test_confirm_commits_add_product(self):
        category = Category.objects.filter(pk=self.product.category_id).first()
        WhatsAppConversation.objects.create(
            vendor=self.vendor, phone=self.phone,
            pending_action="add_product",
            slots={
                "name": "Vernis", "category_id": str(category.id), "category_name": category.name,
                "price": "2500", "description": "Vernis", "stock": 5,
            },
        )
        assistant.handle_message(self.vendor, self.phone, "oui")
        product = Product.objects.filter(name="Vernis", vendor=self.vendor).first()
        self.assertIsNotNone(product)
        self.assertEqual(product.variants.first().price, Decimal("2500"))

    def test_confirm_commits_add_gamme(self):
        other = make_product(self.vendor, name="Poudre", price="3000")
        WhatsAppConversation.objects.create(
            vendor=self.vendor, phone=self.phone,
            pending_action="add_gamme",
            slots={
                "name": "Kit Teint", "price": "8000",
                "product_ids": [str(self.product.id), str(other.id)],
                "product_names": [self.product.name, other.name],
            },
        )
        assistant.handle_message(self.vendor, self.phone, "confirme")
        gamme = GammeDeProduit.objects.filter(name="Kit Teint", vendor=self.vendor).first()
        self.assertIsNotNone(gamme)
        self.assertEqual(gamme.products.count(), 2)


class SendProductImageResultReportingTests(TestCase):
    """Real bug found via live testing: the assistant told the vendor a
    photo was sent even when whatsapp_service.send_image actually failed
    (silently, because send_image's payload shape was wrong — see
    test_sendmako_service.py). The tool-result text handed back to the
    model, and therefore the vendor, must reflect what really happened."""

    def setUp(self):
        self.vendor = make_vendor()
        self.vendor.whatsapp_number = "770000001"
        self.vendor.save()
        self.product = make_product(self.vendor, name="Parfum")
        self.phone = "770000001"

    def _fake_client(self, final_text="Photo envoyée."):
        from catalog.services.llm_provider import TextBlock, ToolUseBlock, TurnResult

        client = MagicMock()
        tool_call = TurnResult(
            stop_reason="tool_use",
            content=[ToolUseBlock(id="1", name="send_product_image", input={"product": "Parfum"})],
        )
        final = TurnResult(stop_reason="end_turn", content=[TextBlock(text=final_text)])
        client.run_turn.side_effect = [tool_call, final]
        client.assistant_message.side_effect = lambda content: {"role": "assistant", "content": content}
        return client

    def test_reports_success_when_send_image_succeeds(self):
        client = self._fake_client()
        with patch("catalog.services.assistant.whatsapp_service.send_image", return_value=True) as mock_send, \
             patch("catalog.services.llm_provider.get_client", return_value=client):
            assistant.handle_message(self.vendor, self.phone, "montre la photo du parfum")

        mock_send.assert_called_once()
        second_call_kwargs = client.run_turn.call_args_list[1].kwargs
        tool_result_messages = second_call_kwargs["messages"][-1]["content"]
        result_text = tool_result_messages[0]["content"]
        self.assertIn("envoyée.", result_text)
        self.assertNotIn("Échec", result_text)

    def test_reports_failure_when_send_image_fails(self):
        """The critical regression check: a failed send must not produce a
        tool_result claiming success."""
        client = self._fake_client()
        with patch("catalog.services.assistant.whatsapp_service.send_image", return_value=False), \
             patch("catalog.services.llm_provider.get_client", return_value=client):
            assistant.handle_message(self.vendor, self.phone, "montre la photo du parfum")

        # Second run_turn call receives the tool_result as the last user message.
        second_call_kwargs = client.run_turn.call_args_list[1].kwargs
        tool_result_messages = second_call_kwargs["messages"][-1]["content"]
        result_text = tool_result_messages[0]["content"]
        self.assertIn("Échec", result_text)
        self.assertNotIn("envoyée.", result_text)


def _add_color_variants(product):
    """Remplace la variante unique de make_product par deux couleurs."""
    product.variants.all().delete()
    color, _ = ProductAttribute.objects.get_or_create(name="Couleur")
    variants = {}
    for value, price, stock in (("Rouge", "4800", 5), ("Nude", "5000", 1)):
        variant = ProductVariant.objects.create(
            product=product, price=Decimal(price), stock=stock, is_active=True,
        )
        variant.attribute_values.add(ProductAttributeValue.objects.get_or_create(attribute=color, value=value)[0])
        variants[value] = variant
    return variants


def _final_client(text="C'est noté."):
    from catalog.services.llm_provider import TextBlock, TurnResult

    client = MagicMock()
    client.run_turn.return_value = TurnResult(stop_reason="end_turn", content=[TextBlock(text=text)])
    return client


class RegisterSaleVariantTests(TestCase):
    def setUp(self):
        self.vendor = make_vendor()
        self.product = make_product(self.vendor, name="Rouge à lèvres")
        self.variants = _add_color_variants(self.product)

    def sale(self, **args):
        return assistant._tool_register_sale(self.vendor, {
            "product": "Rouge à lèvres", "quantity": 1, "payment_method": "CASH", **args,
        })

    def test_several_variants_asks_which_one(self):
        result = self.sale()
        self.assertIsInstance(result, str)
        self.assertIn("Rouge", result)
        self.assertIn("Nude", result)

    def test_chosen_variant_goes_in_draft_with_its_price(self):
        pending = self.sale(variant="nude")["_pending"]
        self.assertEqual(pending["slots"]["variant_id"], str(self.variants["Nude"].id))
        self.assertEqual(pending["slots"]["price"], "5000.00")
        self.assertIn("Nude", pending["draft"])

    def test_insufficient_stock_is_refused(self):
        result = self.sale(variant="Nude", quantity=2)
        self.assertIsInstance(result, str)
        self.assertIn("Stock insuffisant", result)
        self.assertIn("1", result)

    def test_single_variant_product_checks_stock_too(self):
        make_product(self.vendor, name="Savon noir", stock=3)
        result = assistant._tool_register_sale(self.vendor, {
            "product": "Savon noir", "quantity": 4, "payment_method": "CASH",
        })
        self.assertIsInstance(result, str)
        self.assertIn("Stock insuffisant", result)


class ConfirmVariantAndStockTests(TestCase):
    def setUp(self):
        self.vendor = make_vendor()
        self.product = make_product(self.vendor, name="Rouge à lèvres")
        self.variants = _add_color_variants(self.product)
        self.phone = "770000001"

    def pending(self, variant, quantity):
        return WhatsAppConversation.objects.create(
            vendor=self.vendor, phone=self.phone, pending_action="register_sale",
            slots={
                "product_id": str(self.product.id), "product_name": self.product.name,
                "variant_id": str(variant.id), "quantity": quantity, "price": "4800",
                "payment_method": "CASH",
            },
        )

    def test_confirm_deducts_the_chosen_variant(self):
        self.pending(self.variants["Rouge"], 2)
        with patch("catalog.services.assistant.whatsapp_service.send_text"):
            assistant.handle_message(self.vendor, self.phone, "oui")
        self.variants["Rouge"].refresh_from_db()
        self.variants["Nude"].refresh_from_db()
        self.assertEqual(self.variants["Rouge"].stock, 3)
        self.assertEqual(self.variants["Nude"].stock, 1)
        order = Order.objects.get(channel=OrderChannel.POS)
        self.assertEqual(order.items.get().variant, self.variants["Rouge"])

    def test_confirm_rechecks_stock(self):
        """Le stock a pu baisser entre le récapitulatif et le OUI."""
        self.pending(self.variants["Nude"], 1)
        ProductVariant.objects.filter(pk=self.variants["Nude"].pk).update(stock=0)
        with patch("catalog.services.assistant.whatsapp_service.send_text") as send:
            assistant.handle_message(self.vendor, self.phone, "oui")
        self.assertFalse(Order.objects.filter(channel=OrderChannel.POS).exists())
        self.assertIn("Stock insuffisant", send.call_args.args[1])


class ConfirmationWordingTests(TestCase):
    """Le vendeur ne répond pas toujours par un « oui » nu."""

    def setUp(self):
        self.vendor = make_vendor()
        self.product = make_product(self.vendor, name="Fond de teint", price="6000", stock=10)
        self.phone = "770000001"

    def pending(self):
        return WhatsAppConversation.objects.create(
            vendor=self.vendor, phone=self.phone, pending_action="register_sale",
            slots={"product_id": str(self.product.id), "quantity": 1, "price": "6000", "payment_method": "CASH"},
        )

    def reply(self, text):
        with patch("catalog.services.assistant.whatsapp_service.send_text"):
            assistant.handle_message(self.vendor, self.phone, text)

    def test_confirm_phrases_commit(self):
        for text in ("Oui.", "oui !", "Oui je confirme", "OK merci", "Waaw"):
            with self.subTest(text=text):
                convo = self.pending()
                self.reply(text)
                convo.refresh_from_db()
                self.assertEqual(convo.pending_action, "")
                convo.delete()
        self.assertEqual(Order.objects.filter(channel=OrderChannel.POS).count(), 5)

    def test_cancel_phrases_cancel(self):
        for text in ("Non merci", "non.", "Annule stp"):
            with self.subTest(text=text):
                convo = self.pending()
                self.reply(text)
                convo.refresh_from_db()
                self.assertEqual(convo.pending_action, "")
                convo.delete()
        self.assertFalse(Order.objects.filter(channel=OrderChannel.POS).exists())

    def test_yes_with_a_change_does_not_commit(self):
        convo = self.pending()
        self.reply("oui mais 2")
        convo.refresh_from_db()
        self.assertEqual(convo.pending_action, "register_sale")
        self.assertFalse(Order.objects.filter(channel=OrderChannel.POS).exists())


class PendingExpiryTests(TestCase):
    """Un récapitulatif oublié ne bloque pas l'assistant indéfiniment."""

    def setUp(self):
        self.vendor = make_vendor()
        self.product = make_product(self.vendor, name="Fond de teint", price="6000", stock=10)
        self.phone = "770000001"
        self.convo = WhatsAppConversation.objects.create(
            vendor=self.vendor, phone=self.phone, pending_action="register_sale",
            slots={"product_id": str(self.product.id), "quantity": 1, "price": "6000", "payment_method": "CASH"},
        )
        WhatsAppConversation.objects.filter(pk=self.convo.pk).update(
            updated_at=timezone.now() - timedelta(minutes=31),
        )

    def test_late_yes_does_not_commit(self):
        with patch("catalog.services.assistant.whatsapp_service.send_text") as send:
            assistant.handle_message(self.vendor, self.phone, "oui")
        self.convo.refresh_from_db()
        self.assertEqual(self.convo.pending_action, "")
        self.assertFalse(Order.objects.filter(channel=OrderChannel.POS).exists())
        self.assertIn("expiré", send.call_args.args[1])

    def test_new_request_goes_to_the_model(self):
        client = _final_client("Vous avez vendu 0 article aujourd'hui.")
        with patch("catalog.services.assistant.whatsapp_service.send_text") as send, \
             patch("catalog.services.llm_provider.get_client", return_value=client):
            assistant.handle_message(self.vendor, self.phone, "Combien de ventes aujourd'hui ?")
        self.convo.refresh_from_db()
        self.assertEqual(self.convo.pending_action, "")
        self.assertTrue(client.run_turn.called)
        self.assertEqual(send.call_args.args[1], "Vous avez vendu 0 article aujourd'hui.")


class EmptyAnswerTests(TestCase):
    """Refus du modèle ou boucle d'outils épuisée : le vendeur reçoit
    quand même une réponse au lieu du seul « Un instant »."""

    def setUp(self):
        self.vendor = make_vendor()
        self.phone = "770000001"

    def test_refusal_without_text_still_answers(self):
        from catalog.services.llm_provider import TurnResult

        client = MagicMock()
        client.run_turn.return_value = TurnResult(stop_reason="refusal", content=[])
        with patch("catalog.services.assistant.whatsapp_service.send_text") as send, \
             patch("catalog.services.llm_provider.get_client", return_value=client):
            assistant.handle_message(self.vendor, self.phone, "Bonjour")
        self.assertTrue(send.called)
        self.assertIn("reformuler", send.call_args.args[1])

    def test_draft_is_sent_when_model_stays_silent(self):
        """Un récapitulatif en attente doit être vu, sinon le OUI suivant
        validerait une vente que le vendeur n'a jamais relue."""
        from catalog.services.llm_provider import ToolUseBlock, TurnResult

        make_product(self.vendor, name="Savon noir", price="1500", stock=10)
        client = MagicMock()
        client.run_turn.side_effect = [
            TurnResult(stop_reason="tool_use", content=[ToolUseBlock(
                id="1", name="register_sale",
                input={"product": "Savon noir", "quantity": 2, "payment_method": "CASH"},
            )]),
            TurnResult(stop_reason="refusal", content=[]),
        ]
        client.assistant_message.side_effect = lambda content: {"role": "assistant", "content": content}
        with patch("catalog.services.assistant.whatsapp_service.send_text") as send, \
             patch("catalog.services.llm_provider.get_client", return_value=client):
            assistant.handle_message(self.vendor, self.phone, "2 savons noirs en espèces")
        self.assertIn("Récapitulatif de la vente", send.call_args.args[1])
