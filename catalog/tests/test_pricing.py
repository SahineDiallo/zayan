from decimal import Decimal

from django.test import TestCase

from catalog.models import CartItem, Cart
from .factories import make_product, make_vendor


class MinPriceTests(TestCase):
    def setUp(self):
        self.vendor = make_vendor()

    def test_no_promo_returns_base(self):
        p = make_product(self.vendor, price="1000")
        self.assertEqual(p.min_price, Decimal("1000"))

    def test_real_promo_wins(self):
        p = make_product(self.vendor, price="1000", promo="700")
        self.assertEqual(p.min_price, Decimal("700"))

    def test_stale_promo_above_base_is_ignored(self):
        # The bug that showed a 21 000 "promo" as the price of a 100 F product.
        p = make_product(self.vendor, price="100", promo="21000")
        self.assertEqual(p.min_price, Decimal("100"))


class CartUnitPriceTests(TestCase):
    def setUp(self):
        self.vendor = make_vendor()
        self.cart = Cart.objects.create(session_key="s1")

    def _item(self, product):
        return CartItem.objects.create(
            cart=self.cart, product=product, variant=product.variants.first(), quantity=2
        )

    def test_uses_promo_when_lower(self):
        p = make_product(self.vendor, price="1000", promo="800")
        self.assertEqual(self._item(p).unit_price, Decimal("800"))

    def test_ignores_promo_when_higher(self):
        p = make_product(self.vendor, price="1000", promo="5000")
        item = self._item(p)
        self.assertEqual(item.unit_price, Decimal("1000"))
        self.assertEqual(item.line_total, Decimal("2000"))
