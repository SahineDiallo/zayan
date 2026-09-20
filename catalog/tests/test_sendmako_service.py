"""catalog.services.whatsapp.SendmakoService — payload shapes sent to
Sendmako's real /api/send-message endpoint. Real bug found via live
testing: Sendmako's public docs show a nested {"image": {"url", "caption"}}
shape, but the actual server-side serializer (messaging/serializers.py)
expects flat camelCase fields (imageUrl, caption) — send_image's real
payload must match the serializer, not the docs."""
from unittest.mock import MagicMock, patch

from django.test import TestCase, override_settings

from catalog.services.whatsapp import SendmakoService
from catalog.tests.factories import make_order, make_product, make_vendor


@override_settings(SENDMAKO_API_KEY="test-key", SENDMAKO_API_URL="https://sendmako.test/api/send-message")
class SendImageTests(TestCase):
    def setUp(self):
        self.service = SendmakoService()

    @patch("catalog.services.whatsapp.requests.post")
    def test_payload_uses_flat_camelcase_fields(self, mock_post):
        mock_post.return_value = MagicMock(status_code=200)
        self.service.send_image("770000001", "https://zayan-sn.com/media/x.jpg", "Mon produit")

        sent_json = mock_post.call_args.kwargs["json"]
        self.assertEqual(sent_json["type"], "image")
        self.assertEqual(sent_json["imageUrl"], "https://zayan-sn.com/media/x.jpg")
        self.assertEqual(sent_json["caption"], "Mon produit")
        self.assertNotIn("image", sent_json)

    @patch("catalog.services.whatsapp.requests.post")
    def test_returns_true_on_success(self, mock_post):
        mock_post.return_value = MagicMock(status_code=200)
        mock_post.return_value.raise_for_status = MagicMock()
        self.assertTrue(self.service.send_image("770000001", "https://x/y.jpg"))

    @patch("catalog.services.whatsapp.requests.post")
    def test_returns_false_on_http_error(self, mock_post):
        import requests
        mock_post.return_value.raise_for_status.side_effect = requests.HTTPError("400")
        self.assertFalse(self.service.send_image("770000001", "https://x/y.jpg"))

    def test_returns_false_for_invalid_phone(self):
        self.assertFalse(self.service.send_image("not-a-phone", "https://x/y.jpg"))


@override_settings(SENDMAKO_API_KEY="test-key", FRONTEND_URL="https://zayan-sn.com")
class CustomerMessageShopLinkTests(TestCase):
    """Order-confirmation and POS-receipt messages sent to the customer
    must carry a link to the shop's storefront, so they can check on the
    shop directly — same message whether the order came from checkout or
    from the POS."""

    def setUp(self):
        self.service = SendmakoService()

    @patch("catalog.services.whatsapp.requests.post")
    def test_new_order_confirmation_includes_shop_link(self, mock_post):
        mock_post.return_value = MagicMock(status_code=200)
        vendor = make_vendor(name="Ma Boutique")
        product = make_product(vendor)
        order = make_order(vendors_products=[(product, 1)])
        order.customer_phone = "770000001"
        order.save()

        self.service.notify_new_order_client(order)

        sent_text = mock_post.call_args.kwargs["json"]["text"]
        self.assertIn(f"https://zayan-sn.com/boutiques/{vendor.slug}", sent_text)

    @patch("catalog.services.whatsapp.requests.post")
    def test_new_order_confirmation_includes_one_link_per_vendor(self, mock_post):
        mock_post.return_value = MagicMock(status_code=200)
        vendor_a = make_vendor(name="Boutique A")
        vendor_b = make_vendor(name="Boutique B")
        order = make_order(vendors_products=[
            (make_product(vendor_a), 1), (make_product(vendor_b), 1),
        ])
        order.customer_phone = "770000001"
        order.save()

        self.service.notify_new_order_client(order)

        sent_text = mock_post.call_args.kwargs["json"]["text"]
        self.assertIn(f"https://zayan-sn.com/boutiques/{vendor_a.slug}", sent_text)
        self.assertIn(f"https://zayan-sn.com/boutiques/{vendor_b.slug}", sent_text)

    @patch("catalog.services.whatsapp.requests.post")
    def test_pos_receipt_includes_shop_link(self, mock_post):
        mock_post.return_value = MagicMock(status_code=200)
        vendor = make_vendor(name="Ma Boutique")
        product = make_product(vendor)
        order = make_order(vendors_products=[(product, 1)])
        order.customer_phone = "770000001"
        order.save()

        self.service.notify_receipt(order, vendor)

        sent_text = mock_post.call_args.kwargs["json"]["text"]
        self.assertIn(f"https://zayan-sn.com/boutiques/{vendor.slug}", sent_text)
