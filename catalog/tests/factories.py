"""Tiny hand-rolled object factories for the money-path tests. No external
factory library — just the minimum fields to make a valid graph."""

import uuid
from decimal import Decimal

from django.contrib.auth import get_user_model

from catalog.models import (
    Category, Order, OrderItem, OrderStatus, PaymentMethod, PaymentStatus,
    Product, ProductVariant,
)
from vendors.models import Vendor, VendorPlan

User = get_user_model()


def make_vendor(name=None, wave_number="770000001", status="APPROVED", plan=VendorPlan.WURUS):
    """Wurus par défaut : les tests qui ne portent pas sur les offres ne
    doivent pas buter sur les limites de la grille."""
    name = name or f"Vendor {uuid.uuid4().hex[:6]}"
    return Vendor.objects.create(name=name, wave_number=wave_number, status=status, plan=plan)


def make_driver(vendor, name="Livreur", phone="770009999", vehicle_type="MOTO"):
    from catalog.models import Driver
    return Driver.objects.create(
        vendor=vendor, name=name, phone=phone, vehicle_type=vehicle_type,
    )


def make_user(email=None, is_staff=False):
    email = email or f"u{uuid.uuid4().hex[:8]}@ex.com"
    u = User.objects.create(username=email, email=email, is_staff=is_staff)
    u.set_unusable_password()
    u.save()
    return u


def make_vendor_owner(vendor, email=None):
    """A user with an OWNER VendorStaff row for `vendor`."""
    from vendors.models import VendorStaff, VendorStaffRole
    u = make_user(email)
    VendorStaff.objects.create(
        vendor=vendor, user=u, role=VendorStaffRole.OWNER,
        can_manage_orders=True, can_manage_products=True,
    )
    return u


def make_category(name=None):
    return Category.objects.create(name=name or f"Cat {uuid.uuid4().hex[:6]}")


def make_product(vendor, category=None, name=None, price="1000", promo=None, stock=10):
    category = category or make_category()
    product = Product.objects.create(
        name=name or f"Prod {uuid.uuid4().hex[:6]}",
        vendor=vendor,
        category=category,
        product_type="SIMPLE",
    )
    ProductVariant.objects.create(
        product=product,
        price=Decimal(str(price)),
        promo_price=None if promo is None else Decimal(str(promo)),
        stock=stock,
        is_active=True,
    )
    return product


def make_order(*, vendors_products, payment_status=PaymentStatus.PAID,
               payment_method=PaymentMethod.WAVE, status=OrderStatus.CONFIRMED,
               shipping_cost="1000", wave_session="cos-test", qty=1):
    """vendors_products: list of (product, qty). Builds an Order + items."""
    order = Order.objects.create(
        customer_name="Test Buyer",
        customer_phone="770000000",
        shipping_address="1 rue test",
        shipping_city="Dakar",
        payment_status=payment_status,
        payment_method=payment_method,
        status=status,
        shipping_cost=Decimal(str(shipping_cost)),
        wave_checkout_session_id=wave_session,
    )
    subtotal = Decimal("0")
    for product, q in vendors_products:
        variant = product.variants.first()
        line = Decimal(str(variant.price)) * q
        subtotal += line
        OrderItem.objects.create(
            order=order, product=product, variant=variant,
            product_name=product.name, unit_price=variant.price, quantity=q,
            status=status,
        )
    order.subtotal = subtotal
    order.total = subtotal + order.shipping_cost
    if payment_status == PaymentStatus.PAID and not order.paid_at:
        from django.utils import timezone
        order.paid_at = timezone.now()
    order.save()
    return order
