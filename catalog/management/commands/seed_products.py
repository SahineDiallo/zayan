import random
from django.core.management.base import BaseCommand
from django.utils.text import slugify
from django.db import transaction
from django.utils.crypto import get_random_string

from catalog.models import Category, Product, ProductVariant, ProductType


PRODUCTS_PER_CATEGORY = 13
MAX_SLUG_LENGTH = 50  # Match your model's max_length


class Command(BaseCommand):
    help = "Delete all products and recreate demo products for level-3 categories"

    @transaction.atomic
    def handle(self, *args, **options):
        self.stdout.write("🧹 Deleting existing products...")
        ProductVariant.objects.all().delete()
        Product.objects.all().delete()

        level_3_categories = Category.objects.filter(children__isnull=True)

        total_products = 0

        for category in level_3_categories:
            for i in range(1, PRODUCTS_PER_CATEGORY + 1):
                product_type = random.choice(
                    [ProductType.SIMPLE, ProductType.VARIABLE]
                )

                product_name = f"{category.name} {i}"
                
                # Create a base slug and ensure it doesn't exceed max length
                base_slug = slugify(product_name)
                
                # Truncate if too long, but keep it readable
                if len(base_slug) > 30:  # Leave room for ID suffix
                    base_slug = base_slug[:30].rstrip('-')
                
                # Create unique slug with shorter suffix
                suffix = get_random_string(6).lower()
                slug = f"{base_slug}-{suffix}"
                
                # Final safety check
                if len(slug) > MAX_SLUG_LENGTH:
                    slug = slug[:MAX_SLUG_LENGTH].rstrip('-')

                product = Product.objects.create(
                    name=product_name,
                    slug=slug,
                    category=category,
                    product_type=product_type,
                )

                if product_type == ProductType.SIMPLE:
                    self._create_simple_variant(product)
                else:
                    self._create_variable_variants(product)

                total_products += 1

        self.stdout.write(
            self.style.SUCCESS(f"✅ {total_products} products created successfully")
        )

    def _create_simple_variant(self, product):
        short_id = str(product.id).split("-")[0]
        ProductVariant.objects.create(
            product=product,
            sku=f"SKU-{short_id}-S",
            price=random.randint(3000, 25000),
            stock=random.randint(5, 100),
        )

    def _create_variable_variants(self, product):
        short_id = str(product.id).split("-")[0]
        for idx in range(1, random.randint(2, 4) + 1):
            ProductVariant.objects.create(
                product=product,
                sku=f"SKU-{short_id}-V{idx}",
                price=random.randint(3000, 25000),
                stock=random.randint(5, 100),
            )