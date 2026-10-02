"""One-time backfill for variants created before the SKU/barcode
auto-generation fix (ProductVariant.save() previously never ran its
post-create logic for any variant made via .objects.create() directly —
see the `self._state.adding` fix). Only ever sets a field that is
currently blank/null; never touches price, stock, or anything else.

    python manage.py backfill_variant_codes          # apply
    python manage.py backfill_variant_codes --dry-run
"""
from django.core.management.base import BaseCommand
from django.db.models import Q

from catalog.models import ProductVariant


class Command(BaseCommand):
    help = "Backfill sku/barcode for existing variants that predate the auto-generation fix."

    def add_arguments(self, parser):
        parser.add_argument("--dry-run", action="store_true")

    def handle(self, *args, **opts):
        missing = ProductVariant.objects.filter(
            Q(sku__isnull=True) | Q(sku="") | Q(barcode__isnull=True) | Q(barcode="")
        ).distinct()
        total = missing.count()
        if opts["dry_run"]:
            self.stdout.write(f"{total} variant(s) would be updated (dry run, nothing changed).")
            return

        updated = 0
        for variant in missing.iterator():
            fields = []
            if not variant.sku:
                # Same collision-retry as ProductVariant.save()'s own inline
                # logic (not reusable as written, since it lives inside
                # save()'s `creating` branch, which is False here on an
                # update) — generate_sku()'s bare "US-{product id}" base has
                # no disambiguation of its own for a variant with no size/
                # color/attributes.
                base = variant.generate_sku()
                sku = base
                counter = 2
                while ProductVariant.objects.exclude(pk=variant.pk).filter(sku=sku).exists():
                    sku = f"{base}-{counter}"
                    counter += 1
                variant.sku = sku
                fields.append("sku")
            if not variant.barcode:
                variant.barcode = variant.generate_barcode()
                fields.append("barcode")
            if fields:
                variant.save(update_fields=fields)
                updated += 1

        self.stdout.write(self.style.SUCCESS(f"Backfilled {updated} of {total} variant(s)."))
