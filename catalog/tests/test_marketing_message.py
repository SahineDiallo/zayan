"""OrderViewSet.send_marketing_message — sends a WhatsApp text (+ optional
product link/images) to a vendor's own clients. Must never let a vendor
message a number that isn't actually one of their own customers."""
from unittest.mock import patch

from rest_framework.test import APITestCase

from catalog.models import Order, PaymentMethod
from .factories import make_order, make_product, make_vendor, make_vendor_owner


class SendMarketingMessageTests(APITestCase):
    def setUp(self):
        self.vendor = make_vendor()
        self.owner = make_vendor_owner(self.vendor)
        self.client.force_authenticate(self.owner)
        self.product = make_product(self.vendor, price="5000")
        order = make_order(vendors_products=[(self.product, 1)], payment_method=PaymentMethod.CASH)
        Order.objects.filter(pk=order.pk).update(customer_phone="781112233", customer_name="Awa Ba")

    @patch("catalog.views.whatsapp_service.send_text", return_value=True)
    @patch("catalog.views.whatsapp_service.send_image", return_value=True)
    def test_sends_text_with_product_link_to_own_client(self, mock_image, mock_text):
        r = self.client.post('/api/orders/send_marketing_message/', {
            "customer_phones": ["781112233"],
            "product": str(self.product.id),
            "message": "Nouvelle collection dispo !",
        }, format="json")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.data["sent"], ["781112233"])
        self.assertEqual(r.data["failed"], [])
        mock_text.assert_called_once()
        sent_phone, sent_text = mock_text.call_args.args
        self.assertEqual(sent_phone, "781112233")
        self.assertIn("Nouvelle collection dispo !", sent_text)
        self.assertIn(self.product.name, sent_text)
        self.assertIn(self.product.slug, sent_text)

    @patch("catalog.views.whatsapp_service.send_text", return_value=True)
    def test_rejects_phone_that_is_not_a_real_client(self, mock_text):
        r = self.client.post('/api/orders/send_marketing_message/', {
            "customer_phones": ["770000099"],
            "message": "Promo !",
        }, format="json")
        self.assertEqual(r.status_code, 400, r.content)
        mock_text.assert_not_called()

    @patch("catalog.views.whatsapp_service.send_text", return_value=True)
    def test_rejects_other_vendors_product(self, mock_text):
        other_vendor = make_vendor()
        other_product = make_product(other_vendor, price="3000")
        r = self.client.post('/api/orders/send_marketing_message/', {
            "customer_phones": ["781112233"],
            "product": str(other_product.id),
            "message": "Promo !",
        }, format="json")
        self.assertEqual(r.status_code, 403, r.content)
        mock_text.assert_not_called()

    def test_requires_message(self):
        r = self.client.post('/api/orders/send_marketing_message/', {
            "customer_phones": ["781112233"],
        }, format="json")
        self.assertEqual(r.status_code, 400, r.content)

    def test_requires_authentication(self):
        self.client.force_authenticate(None)
        r = self.client.post('/api/orders/send_marketing_message/', {
            "customer_phones": ["781112233"],
            "message": "Promo !",
        }, format="json")
        self.assertIn(r.status_code, (401, 403))


class MarketingImageUploadTests(APITestCase):
    def setUp(self):
        self.vendor = make_vendor()
        self.owner = make_vendor_owner(self.vendor)
        self.client.force_authenticate(self.owner)

    def _png_upload(self):
        import io
        from PIL import Image
        from django.core.files.uploadedfile import SimpleUploadedFile

        buf = io.BytesIO()
        Image.new("RGB", (2, 2)).save(buf, format="PNG")
        buf.seek(0)
        return SimpleUploadedFile("promo.png", buf.read(), content_type="image/png")

    def test_owner_can_upload_marketing_image(self):
        r = self.client.post('/api/marketing-images/', {
            "vendor": str(self.vendor.id),
            "image": self._png_upload(),
        }, format="multipart")
        self.assertEqual(r.status_code, 201, r.content)
        self.assertTrue(r.data["image_url"].startswith("http"))

    def test_other_vendor_cannot_upload(self):
        other_owner = make_vendor_owner(make_vendor())
        self.client.force_authenticate(other_owner)
        r = self.client.post('/api/marketing-images/', {
            "vendor": str(self.vendor.id),
            "image": self._png_upload(),
        }, format="multipart")
        self.assertEqual(r.status_code, 403, r.content)
