"""Populate one specific vendor with a rich, realistic demo history — real
perfume products, ~6 months of orders/clients/deliveries/settlements — for
client-facing sales demos. Scoped to a single vendor by slug, unlike
seed_delivery_demo (which seeds every approved vendor).

Everything is written via the ORM only — never calls the Wave client or the
real settlement/delivery services, so no real money moves. Demo rows are
tagged (Order.notes / Driver.notes contain "[DEMO]") so --wipe only removes
what this command created.

    python manage.py seed_vendor_demo --vendor shop-thiam
    python manage.py seed_vendor_demo --vendor shop-thiam --wipe
    python manage.py seed_vendor_demo --vendor shop-thiam --orders 150 --months 6
"""
import random
import secrets
from decimal import Decimal

import requests
from django.core.files.base import ContentFile
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone
from datetime import timedelta

from catalog.models import (
    Category, Driver, Delivery, DeliveryStatus, Order, OrderItem, OrderStatus,
    PaymentMethod, PaymentStatus, Product, ProductVariant, SettlementStatus,
    VehicleType, VendorQuartierDefault, VendorSettlement,
)
from vendors.models import Vendor, VendorDeliveryZone

TAG = "[DEMO]"

QUARTIERS = [
    "Plateau", "Médina", "Fann", "Point E", "Mermoz", "Sacré-Coeur", "Liberté 6",
    "Grand Dakar", "HLM", "Ouakam", "Ngor", "Almadies", "Yoff", "Parcelles Assainies",
    "Grand Yoff", "Sicap Baobab", "Dieuppeul", "Castors",
]
FIRST = ["Awa", "Fatou", "Mariama", "Aïssatou", "Ndeye", "Sokhna", "Khady", "Bineta",
         "Rama", "Adama", "Coumba", "Astou", "Mame Diarra", "Aminata", "Seynabou",
         "Moussa", "Ibrahima", "Cheikh", "Modou", "Ousmane", "Abdou", "Pape", "Alioune",
         "Serigne", "Babacar", "Mamadou", "Assane", "Lamine", "Malick", "Souleymane"]
LAST = ["Diop", "Ndiaye", "Fall", "Gueye", "Sow", "Ba", "Diallo", "Sarr", "Faye",
        "Mbaye", "Cissé", "Sy", "Kane", "Camara", "Seck", "Dieng", "Niang",
        "Diagne", "Touré", "Mendy", "Badji", "Boye", "Samb", "Wade"]
DRIVER_NAMES = ["Modou", "Assane", "Pape Malick", "Ibou", "Cheikh", "Baye", "Serigne Fallou", "Mor"]
NOTES = ["Portail bleu", "Sonner 2 fois", "Appeler à l'arrivée", "Immeuble en face de la mosquée",
         "3e étage", "Boutique au coin", "Devant la pharmacie", ""]

# 10 perfumes — niche/designer-style names plausible for a Dakar parfumerie,
# spread across the three Parfum sub-categories with realistic FCFA pricing
# and a real product photo (downloaded once, cached locally by the command).
PERFUMES = [
    ("Oud Royal Intense", "parfums-homme", "Homme", 35000,
     "https://images.unsplash.com/photo-1541643600914-78b084683601?w=800"),
    ("Baraka Homme Cuir & Épices", "parfums-homme", "Homme", 28000,
     "https://images.unsplash.com/photo-1587017539504-67cfbddac569?w=800"),
    ("Sahel Noir Absolu", "parfums-homme", "Homme", 32000,
     "https://images.unsplash.com/photo-1592945403244-b3fbafd7f539?w=800"),
    ("Teranga Bois de Santal", "parfums-homme", "Homme", 27000,
     "https://images.unsplash.com/photo-1523293182086-7651a899d37f?w=800"),
    ("Fleur de Thiès Eau de Parfum", "parfums-femme", "Femme", 30000,
     "https://images.unsplash.com/photo-1592914610354-fd1b81ad7cc9?w=800"),
    ("Jasmin de Dakar Élixir", "parfums-femme", "Femme", 26000,
     "https://images.unsplash.com/photo-1588405748880-12d1d2a59d32?w=800"),
    ("Rose Sahélienne Intense", "parfums-femme", "Femme", 29000,
     "https://images.unsplash.com/photo-1588405748880-12d1d2a59d32?w=800"),
    ("Ambre & Miel Femme", "parfums-femme", "Femme", 24000,
     "https://images.unsplash.com/photo-1600612253971-422e7f7faeb6?w=800"),
    ("Essence de Gorée Mixte", "parfums-mixtes", "Unisexe", 22000,
     "https://images.unsplash.com/photo-1615634260167-c8cdede054de?w=800"),
    ("Lumière d'Almadies Eau Fraîche", "parfums-mixtes", "Unisexe", 20000,
     "https://images.unsplash.com/photo-1631730486572-226d1f595b68?w=800"),
]
SIZES = [("50ml", 1.0), ("100ml", 1.7)]


def rand_phone():
    return f"7{random.choice('05678')}{random.randint(1000000, 9999999)}"


class Command(BaseCommand):
    help = "Seed one vendor with ~6 months of demo perfume products, orders, clients and deliveries."

    def add_arguments(self, parser):
        parser.add_argument("--vendor", required=True, help="Vendor slug (e.g. shop-thiam)")
        parser.add_argument("--orders", type=int, default=120)
        parser.add_argument("--months", type=int, default=6)
        parser.add_argument("--wipe", action="store_true")

    def handle(self, *args, **opts):
        try:
            vendor = Vendor.objects.get(slug=opts["vendor"])
        except Vendor.DoesNotExist:
            raise CommandError(f"No vendor with slug '{opts['vendor']}'.")

        if opts["wipe"]:
            self._wipe(vendor)
            return

        with transaction.atomic():
            products = self._make_products(vendor)
            self._ensure_zones(vendor)
            drivers = self._make_drivers(vendor)
            self._make_quartier_defaults(vendor, drivers)

            now = timezone.now()
            window_start = now - timedelta(days=opts["months"] * 30)
            recent_start = now - timedelta(days=10)
            full_span = int((now - window_start).total_seconds())
            recent_span = int((now - recent_start).total_seconds())

            made = 0
            for _ in range(opts["orders"]):
                # ~20% land in the last 10 days so the pipeline shows live
                # activity, not just a closed-out history.
                if random.random() < 0.2:
                    created = recent_start + timedelta(seconds=random.randint(0, max(recent_span, 1)))
                else:
                    created = window_start + timedelta(seconds=random.randint(0, full_span))
                self._make_order(vendor, products, drivers, created, now)
                made += 1

        self.stdout.write(self.style.SUCCESS(
            f"Seeded {len(products)} products and {made} demo orders for '{vendor.name}'."
        ))

    # ------------------------------------------------------------------ wipe
    def _wipe(self, vendor):
        demo_orders = Order.objects.filter(notes__contains=TAG, items__product__vendor=vendor).distinct()
        n_o = demo_orders.count()
        demo_orders.delete()  # cascades items, deliveries, settlements
        demo_drivers = Driver.objects.filter(vendor=vendor, notes__contains=TAG)
        VendorQuartierDefault.objects.filter(driver__in=demo_drivers).delete()
        n_d = demo_drivers.count()
        demo_drivers.delete()
        demo_products = Product.objects.filter(vendor=vendor, sku__startswith="DEMO-")
        n_p = demo_products.count()
        demo_products.delete()
        self.stdout.write(self.style.SUCCESS(
            f"Wiped {n_o} demo order(s), {n_d} demo driver(s), {n_p} demo product(s) for '{vendor.name}'."
        ))

    # ------------------------------------------------------------ products
    def _download_image(self, url):
        try:
            resp = requests.get(url, timeout=15)
            resp.raise_for_status()
            return ContentFile(resp.content)
        except Exception:
            return None

    def _make_products(self, vendor):
        existing = set(vendor.products.filter(sku__startswith="DEMO-").values_list("sku", flat=True))
        products = []
        for i, (name, cat_slug, gender, base_price, image_url) in enumerate(PERFUMES, start=1):
            sku = f"DEMO-PARFUM-{i:02d}"
            if sku in existing:
                products.append(Product.objects.get(vendor=vendor, sku=sku))
                continue
            category = Category.objects.filter(slug=cat_slug).first() or Category.objects.order_by("id").first()
            product = Product.objects.create(
                name=name,
                vendor=vendor,
                category=category,
                description=(
                    f"{name} — une fragrance {gender.lower()} envoûtante, sillage longue durée, "
                    f"idéale pour toutes les occasions. Flacon vaporisateur, fabrication soignée."
                ),
                sku=sku,
                product_type="SIMPLE" if len(SIZES) == 1 else "VARIABLE",
                is_active=True,
                is_best_seller=(i <= 3),
            )
            image_file = self._download_image(image_url)
            if image_file:
                product.image.save(f"{sku}.jpg", image_file, save=True)

            for size_label, multiplier in SIZES:
                price = Decimal(int(base_price * multiplier))
                ProductVariant.objects.create(
                    product=product, price=price, stock=random.randint(15, 60),
                    size=size_label, is_active=True,
                )
            products.append(product)
        return products

    # ------------------------------------------------------------ fixtures
    def _ensure_zones(self, vendor):
        existing = set(vendor.delivery_zones.values_list("zone_name", flat=True))
        for q in random.sample(QUARTIERS, 8):
            if q in existing:
                continue
            VendorDeliveryZone.objects.get_or_create(
                vendor=vendor, zone_name=q,
                defaults={"fee": Decimal(random.choice([1500, 2000, 2500, 3000]))},
            )

    def _make_drivers(self, vendor):
        if vendor.drivers.filter(notes__contains=TAG).exists():
            return list(vendor.drivers.filter(notes__contains=TAG))
        drivers = []
        for nm in random.sample(DRIVER_NAMES, 3):
            drivers.append(Driver.objects.create(
                vendor=vendor, name=nm, full_name=f"{nm} {random.choice(LAST)}",
                phone=rand_phone(),
                vehicle_type=random.choice([VehicleType.MOTO, VehicleType.MOTO, VehicleType.TRICYCLE]),
                is_active=True, notes=TAG,
            ))
        return drivers

    def _make_quartier_defaults(self, vendor, drivers):
        for q in random.sample(QUARTIERS, 5):
            VendorQuartierDefault.objects.update_or_create(
                vendor=vendor, quartier=q, defaults={"driver": random.choice(drivers)},
            )

    # ------------------------------------------------------------ one order
    def _status_for_age(self, age_days):
        if age_days > 6:
            return random.choices(
                [OrderStatus.DELIVERED, OrderStatus.CANCELLED, OrderStatus.SHIPPED],
                weights=[92, 5, 3])[0]
        if age_days >= 2:
            return random.choices(
                [OrderStatus.DELIVERED, OrderStatus.SHIPPED, OrderStatus.PROCESSING],
                weights=[45, 35, 20])[0]
        return random.choices(
            [OrderStatus.PENDING, OrderStatus.CONFIRMED, OrderStatus.PROCESSING, OrderStatus.SHIPPED],
            weights=[30, 30, 25, 15])[0]

    _DELIVERY_FOR_ORDER = {
        OrderStatus.PENDING: DeliveryStatus.UNASSIGNED,
        OrderStatus.CONFIRMED: DeliveryStatus.ASSIGNED,
        OrderStatus.PROCESSING: DeliveryStatus.PICKED_UP,
        OrderStatus.SHIPPED: DeliveryStatus.OUT_FOR_DELIVERY,
        OrderStatus.DELIVERED: DeliveryStatus.DELIVERED,
        OrderStatus.CANCELLED: DeliveryStatus.FAILED,
    }

    def _make_order(self, vendor, products, drivers, created, now):
        age_days = (now - created).total_seconds() / 86400
        status = self._status_for_age(age_days)
        quartier = random.choice(QUARTIERS)
        wave = random.random() < 0.65
        pay_status = PaymentStatus.PAID if (wave or status != OrderStatus.PENDING) else PaymentStatus.PENDING
        pay_method = PaymentMethod.WAVE if wave else PaymentMethod.CASH

        cust = f"{random.choice(FIRST)} {random.choice(LAST)}"
        fee = Decimal(random.choice([1500, 2000, 2500, 3000]))

        order = Order.objects.create(
            customer_name=cust, customer_phone=rand_phone(),
            shipping_address=f"{random.choice(['Villa', 'Immeuble', 'Cité'])} {random.randint(1, 400)}",
            shipping_city="Dakar", shipping_quartier=quartier,
            status=status, payment_status=pay_status, payment_method=pay_method,
            shipping_cost=fee, channel="ONLINE", fulfilment_mode="ZAYAN_DELIVERS",
            notes=TAG,
        )
        order.order_number = f"ORD-{created.strftime('%Y%m%d')}-{secrets.token_hex(4)}"

        item_status = OrderStatus.CANCELLED if status == OrderStatus.CANCELLED else status
        subtotal = Decimal("0")
        for p in random.sample(products, min(len(products), random.randint(1, 3))):
            variant = random.choice(list(p.variants.all()))
            qty = random.randint(1, 2)
            subtotal += Decimal(str(variant.price)) * qty
            it = OrderItem.objects.create(
                order=order, product=p, variant=variant, product_name=p.name,
                variant_details=f"Taille: {variant.size}" if variant.size else "",
                unit_price=variant.price, quantity=qty, status=item_status,
            )
            OrderItem.objects.filter(pk=it.pk).update(created_at=created, updated_at=created)

        order.subtotal = subtotal
        order.total = subtotal + fee
        if pay_status == PaymentStatus.PAID:
            order.paid_at = created + timedelta(minutes=random.randint(2, 90))
        if status == OrderStatus.CANCELLED:
            order.cancelled_at = created + timedelta(hours=random.randint(1, 20))
            order.cancel_reason = "Demo — annulée"
            order.cancelled_by_role = "BUYER"
        order.save()
        Order.objects.filter(pk=order.pk).update(created_at=created, updated_at=created)

        dstatus = self._DELIVERY_FOR_ORDER[status]
        default = VendorQuartierDefault.objects.filter(vendor=vendor, quartier=quartier).first()
        driver = (default.driver if default else (random.choice(drivers) if drivers else None))
        if dstatus == DeliveryStatus.UNASSIGNED:
            driver = None

        assigned_at = picked_at = out_at = delivered_at = failed_at = None
        t = created
        if dstatus != DeliveryStatus.UNASSIGNED:
            t = assigned_at = created + timedelta(hours=random.randint(1, 6))
        if dstatus in (DeliveryStatus.PICKED_UP, DeliveryStatus.OUT_FOR_DELIVERY, DeliveryStatus.DELIVERED, DeliveryStatus.FAILED):
            t = picked_at = t + timedelta(hours=random.randint(1, 4))
        if dstatus in (DeliveryStatus.OUT_FOR_DELIVERY, DeliveryStatus.DELIVERED, DeliveryStatus.FAILED):
            t = out_at = t + timedelta(hours=random.randint(1, 3))
        if dstatus == DeliveryStatus.DELIVERED:
            delivered_at = out_at + timedelta(hours=random.randint(1, 8))
        if dstatus == DeliveryStatus.FAILED:
            failed_at = (out_at or assigned_at or created) + timedelta(hours=random.randint(1, 5))

        is_delivered = dstatus == DeliveryStatus.DELIVERED
        d = Delivery.objects.create(
            order=order, vendor=vendor, driver=driver, status=dstatus,
            quartier=quartier, cod_amount=order.shipping_cost,
            cod_collected=is_delivered and (pay_method == PaymentMethod.CASH or random.random() < 0.8),
            recipient_name=(random.choice(FIRST) if is_delivered else ""),
            delivery_note=(random.choice(NOTES) if is_delivered else ""),
            failure_reason=("Client injoignable" if dstatus == DeliveryStatus.FAILED else ""),
            assigned_at=assigned_at, picked_up_at=picked_at, out_at=out_at,
            delivered_at=delivered_at, failed_at=failed_at,
        )
        Delivery.objects.filter(pk=d.pk).update(created_at=created, updated_at=(delivered_at or failed_at or created))

        if is_delivered and pay_status == PaymentStatus.PAID:
            gross = sum(
                (Decimal(str(i.line_total)) for i in order.items.exclude(status=OrderStatus.CANCELLED)),
                Decimal("0"),
            )
            if gross > 0:
                fee_amount = (gross * Decimal(str(vendor.commission_rate or 0)) / Decimal("100")).quantize(Decimal("1"))
                s = VendorSettlement.objects.create(
                    order=order, vendor=vendor, gross_amount=gross, fee_amount=fee_amount,
                    net_amount=gross - fee_amount, status=SettlementStatus.PAID,
                    wave_payout_id=f"pt-demo{secrets.token_hex(5)}", wave_fee="0",
                    paid_at=delivered_at + timedelta(minutes=random.randint(3, 30)),
                )
                VendorSettlement.objects.filter(pk=s.pk).update(created_at=delivered_at, updated_at=delivered_at)
