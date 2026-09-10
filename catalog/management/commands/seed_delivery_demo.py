"""Populate ~4 months of realistic orders + deliveries for a client demo.

Everything is written via the ORM only — it never calls the Wave client or the
settlement/delivery services, so no real money moves. Delivered + Wave-paid
orders get a fake PAID VendorSettlement row so the finance views look complete.

    python manage.py seed_delivery_demo               # add demo data
    python manage.py seed_delivery_demo --wipe        # remove it again
    python manage.py seed_delivery_demo --orders 200 --months 4

Demo rows are tagged: Order.notes / Driver.notes contain "[DEMO]".
"""

import random
import secrets
from datetime import timedelta
from decimal import Decimal

from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone

from catalog.models import (
    Claim, ClaimReason, ClaimRole, ClaimStatus, Delivery, DeliveryStatus, Driver,
    Order, OrderItem, OrderStatus, PaymentMethod, PaymentStatus, Product,
    Refund, RefundChannel, RefundStatus, SettlementStatus, VehicleType,
    VendorQuartierDefault, VendorSettlement,
)
from vendors.models import Vendor, VendorDeliveryZone

TAG = "[DEMO]"

QUARTIERS = [
    "Plateau", "Médina", "Fann", "Point E", "Mermoz", "Sacré-Coeur", "Liberté 6",
    "Grand Dakar", "HLM", "Ouakam", "Ngor", "Almadies", "Yoff", "Parcelles Assainies",
    "Grand Yoff", "Sicap Baobab", "Dieuppeul", "Castors", "Gibraltar", "Hann",
]
FIRST = ["Awa", "Fatou", "Mariama", "Aïssatou", "Ndeye", "Sokhna", "Khady", "Bineta",
         "Rama", "Adama", "Coumba", "Astou", "Mame Diarra", "Aminata", "Seynabou",
         "Moussa", "Ibrahima", "Cheikh", "Modou", "Ousmane", "Abdou", "Pape", "Alioune",
         "Serigne", "Babacar", "Mamadou", "Assane", "Lamine", "Malick", "Souleymane"]
LAST = ["Diop", "Ndiaye", "Fall", "Gueye", "Sow", "Ba", "Diallo", "Sarr", "Faye",
        "Mbaye", "Cissé", "Sy", "Kane", "Thiam", "Camara", "Seck", "Dieng", "Niang",
        "Diagne", "Touré", "Mendy", "Badji", "Boye", "Samb", "Wade"]
DRIVER_NAMES = ["Modou", "Assane", "Pape Malick", "Ibou", "Cheikh", "Baye", "Serigne Fallou",
                "Mor", "Doudou", "Tapha", "Khadim", "Alassane"]
NOTES = ["Portail bleu", "Sonner 2 fois", "Appeler à l'arrivée", "Immeuble en face de la mosquée",
         "3e étage", "Boutique au coin", "Devant la pharmacie", ""]


def rand_phone():
    return f"7{random.choice('05678')}{random.randint(1000000, 9999999)}"


class Command(BaseCommand):
    help = "Seed ~4 months of demo orders + deliveries."

    def add_arguments(self, parser):
        parser.add_argument("--orders", type=int, default=180)
        parser.add_argument("--months", type=int, default=4)
        parser.add_argument("--wipe", action="store_true")

    # ------------------------------------------------------------------ wipe
    def _wipe(self):
        demo_orders = Order.objects.filter(notes__contains=TAG)
        n_o = demo_orders.count()
        demo_orders.delete()  # cascades items, deliveries, settlements, claims, refunds
        demo_drivers = Driver.objects.filter(notes__contains=TAG)
        VendorQuartierDefault.objects.filter(driver__in=demo_drivers).delete()
        n_d = demo_drivers.count()
        demo_drivers.delete()
        # Delivery zones are left in place (no demo tag on them, and they're
        # harmless config the vendor can edit in the UI).
        self.stdout.write(self.style.SUCCESS(f"Wiped {n_o} demo order(s), {n_d} demo driver(s)."))

    # ------------------------------------------------------------------ run
    @transaction.atomic
    def handle(self, *args, **opts):
        if opts["wipe"]:
            self._wipe()
            return

        vendors = list(Vendor.objects.filter(status="APPROVED"))
        if not vendors:
            self.stderr.write("No APPROVED vendors — nothing to seed.")
            return

        now = timezone.now()
        window_start = now - timedelta(days=opts["months"] * 30)

        self._ensure_products(vendors)
        self._ensure_zones(vendors)
        drivers_by_vendor = self._make_drivers(vendors)
        self._make_quartier_defaults(vendors, drivers_by_vendor)

        recent_start = now - timedelta(days=10)
        full_span = int((now - window_start).total_seconds())
        recent_span = int((now - recent_start).total_seconds())

        made = 0
        for _ in range(opts["orders"]):
            # ~25% of orders land in the last 10 days so the pipeline shows a
            # healthy mix of à-assigner / assignée / en livraison, not only livrées.
            if random.random() < 0.25:
                created = recent_start + timedelta(seconds=random.randint(0, recent_span))
            else:
                created = window_start + timedelta(seconds=random.randint(0, full_span))
            self._make_order(vendors, drivers_by_vendor, created, now)
            made += 1

        self._make_claims()
        self.stdout.write(self.style.SUCCESS(
            f"Seeded {made} demo orders across {len(vendors)} vendor(s), "
            f"{sum(len(v) for v in drivers_by_vendor.values())} drivers."
        ))

    # ------------------------------------------------------------ fixtures
    def _ensure_products(self, vendors):
        from catalog.models import Category, ProductVariant
        cat = Category.objects.order_by("id").first()
        catalogue = [
            ("Beurre de Karité Pur", 3500), ("Savon Noir Africain", 2500),
            ("Masque Argile & Aloe", 4200), ("Baume Lèvres Karité", 1800),
            ("Lait Corporel Coco", 5200), ("Gommage Café & Sucre", 4800),
        ]
        for v in vendors:
            if v.products.count() >= 3:
                continue
            for name, price in catalogue[:4]:
                p = Product.objects.create(
                    name=f"{name} — {v.name}", vendor=v, category=cat,
                    product_type="SIMPLE", is_active=True,
                )
                ProductVariant.objects.create(product=p, price=Decimal(price), stock=999, is_active=True)

    def _ensure_zones(self, vendors):
        for v in vendors:
            existing = set(v.delivery_zones.values_list("zone_name", flat=True))
            for q in random.sample(QUARTIERS, 9):
                if q in existing:
                    continue
                VendorDeliveryZone.objects.get_or_create(
                    vendor=v, zone_name=q,
                    defaults={"fee": Decimal(random.choice([1500, 2000, 2500, 3000]))},
                )

    def _make_drivers(self, vendors):
        out = {}
        for v in vendors:
            names = random.sample(DRIVER_NAMES, 4)
            drv = []
            for nm in names:
                drv.append(Driver.objects.create(
                    vendor=v, name=nm, full_name=f"{nm} {random.choice(LAST)}",
                    phone=rand_phone(),
                    vehicle_type=random.choice([
                        VehicleType.MOTO, VehicleType.MOTO, VehicleType.MOTO,
                        VehicleType.TRICYCLE, VehicleType.CAR, VehicleType.BICYCLE,
                    ]),
                    is_active=True, notes=TAG,
                ))
            out[v.id] = drv
        return out

    def _make_quartier_defaults(self, vendors, drivers_by_vendor):
        for v in vendors:
            drv = drivers_by_vendor[v.id]
            for q in random.sample(QUARTIERS, 6):
                VendorQuartierDefault.objects.update_or_create(
                    vendor=v, quartier=q, defaults={"driver": random.choice(drv)},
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

    def _make_order(self, vendors, drivers_by_vendor, created, now):
        age_days = (now - created).total_seconds() / 86400
        status = self._status_for_age(age_days)
        multi = len(vendors) > 1 and random.random() < 0.18
        order_vendors = random.sample(vendors, 2) if multi else [random.choice(vendors)]

        quartier = random.choice(QUARTIERS)
        wave = random.random() < 0.65
        pay_status = PaymentStatus.PAID if wave and status != OrderStatus.PENDING else (
            PaymentStatus.PAID if wave else PaymentStatus.PENDING)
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

        subtotal = Decimal("0")
        item_status = OrderStatus.CANCELLED if status == OrderStatus.CANCELLED else status
        for v in order_vendors:
            prods = list(Product.objects.filter(vendor=v, is_active=True))
            if not prods:
                continue
            for p in random.sample(prods, min(len(prods), random.randint(1, 3))):
                variant = p.variants.first()
                if not variant:
                    continue
                qty = random.randint(1, 3)
                subtotal += Decimal(str(variant.price)) * qty
                it = OrderItem.objects.create(
                    order=order, product=p, variant=variant, product_name=p.name,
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

        # one Delivery per vendor
        dstatus = self._DELIVERY_FOR_ORDER[status]
        real_vendor_ids = set(
            order.items.exclude(status=OrderStatus.CANCELLED)
            .values_list("product__vendor_id", flat=True)
        )
        if status == OrderStatus.CANCELLED:
            real_vendor_ids = {v.id for v in order_vendors}
        vcount = max(1, len(real_vendor_ids))

        for vid in real_vendor_ids:
            drv_pool = drivers_by_vendor.get(vid, [])
            default = VendorQuartierDefault.objects.filter(vendor_id=vid, quartier=quartier).first()
            driver = (default.driver if default else
                      (random.choice(drv_pool) if drv_pool else None))
            if dstatus == DeliveryStatus.UNASSIGNED:
                driver = None

            assigned_at = picked_at = out_at = delivered_at = failed_at = None
            t = created
            if dstatus != DeliveryStatus.UNASSIGNED:
                t = assigned_at = created + timedelta(hours=random.randint(1, 6))
            if dstatus in (DeliveryStatus.PICKED_UP, DeliveryStatus.OUT_FOR_DELIVERY,
                           DeliveryStatus.DELIVERED, DeliveryStatus.FAILED):
                t = picked_at = t + timedelta(hours=random.randint(1, 4))
            if dstatus in (DeliveryStatus.OUT_FOR_DELIVERY, DeliveryStatus.DELIVERED,
                           DeliveryStatus.FAILED):
                t = out_at = t + timedelta(hours=random.randint(1, 3))
            if dstatus == DeliveryStatus.DELIVERED:
                delivered_at = out_at + timedelta(hours=random.randint(1, 8))
            if dstatus == DeliveryStatus.FAILED:
                failed_at = (out_at or assigned_at or created) + timedelta(hours=random.randint(1, 5))

            cod_share = (order.shipping_cost / vcount).quantize(Decimal("1"))
            is_delivered = dstatus == DeliveryStatus.DELIVERED
            d = Delivery.objects.create(
                order=order, vendor_id=vid, driver=driver, status=dstatus,
                quartier=quartier, cod_amount=cod_share,
                cod_collected=is_delivered and (pay_method == PaymentMethod.CASH or random.random() < 0.8),
                recipient_name=(random.choice(FIRST) if is_delivered else ""),
                delivery_note=(random.choice(NOTES) if is_delivered else ""),
                failure_reason=("Client injoignable" if dstatus == DeliveryStatus.FAILED else ""),
                assigned_at=assigned_at, picked_up_at=picked_at, out_at=out_at,
                delivered_at=delivered_at, failed_at=failed_at,
            )
            Delivery.objects.filter(pk=d.pk).update(created_at=created, updated_at=(delivered_at or failed_at or created))

            # fake settlement for delivered + wave-paid
            if is_delivered and pay_method == PaymentMethod.WAVE and pay_status == PaymentStatus.PAID:
                gross = sum(
                    (Decimal(str(i.line_total)) for i in order.items.filter(product__vendor_id=vid)
                     .exclude(status=OrderStatus.CANCELLED)),
                    Decimal("0"),
                )
                if gross > 0:
                    s = VendorSettlement.objects.create(
                        order=order, vendor_id=vid, gross_amount=gross, fee_amount=Decimal("0"),
                        net_amount=gross, status=SettlementStatus.PAID,
                        wave_payout_id=f"pt-demo{secrets.token_hex(5)}", wave_fee="0",
                        paid_at=delivered_at + timedelta(minutes=random.randint(3, 30)),
                    )
                    VendorSettlement.objects.filter(pk=s.pk).update(
                        created_at=delivered_at, updated_at=delivered_at
                    )

    # ------------------------------------------------------------ claims
    def _make_claims(self):
        delivered = list(
            Order.objects.filter(notes__contains=TAG, status=OrderStatus.DELIVERED).order_by("?")[:8]
        )
        for i, order in enumerate(delivered):
            reason = random.choice([
                ClaimReason.DAMAGED, ClaimReason.WRONG_ITEM, ClaimReason.NOT_AS_DESCRIBED,
                ClaimReason.NOT_RECEIVED, ClaimReason.OTHER,
            ])
            resolved = i % 2 == 0
            claim = Claim.objects.create(
                order=order, opened_by_role=ClaimRole.BUYER,
                contact_phone=order.customer_phone, reason=reason,
                detail="Demo — signalement client.",
                status=ClaimStatus.RESOLVED_REFUND if resolved else ClaimStatus.OPEN,
                resolution_note="Remboursement accordé." if resolved else "",
                resolved_at=timezone.now() if resolved else None,
            )
            if resolved:
                Refund.objects.create(
                    order=order, amount=order.subtotal, reason="Litige demo",
                    status=RefundStatus.DONE, channel=RefundChannel.CHECKOUT_REFUND,
                    wave_refund_id=f"rf-demo{secrets.token_hex(4)}",
                )
