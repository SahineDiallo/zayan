# your_app/management/commands/populate_product_flags.py
from django.core.management.base import BaseCommand
from django.utils import timezone
from datetime import timedelta
from catalog.models import Product 
import random

class Command(BaseCommand):
    help = 'Populate is_new, is_best_seller, and is_gamme fields for existing products'

    def add_arguments(self, parser):
        parser.add_argument(
            '--strategy',
            type=str,
            default='smart',
            choices=['smart', 'random', 'recent'],
            help='Strategy to use for marking products (smart, random, recent)'
        )
        
        parser.add_argument(
            '--new-count',
            type=int,
            default=10,
            help='Number of products to mark as new (default: 10)'
        )
        
        parser.add_argument(
            '--bestseller-count',
            type=int,
            default=8,
            help='Number of products to mark as bestsellers (default: 8)'
        )
        
        parser.add_argument(
            '--gamme-count',
            type=int,
            default=6,
            help='Number of products to mark as gamme/featured (default: 6)'
        )
        
        parser.add_argument(
            '--dry-run',
            action='store_true',
            help='Run without making changes (preview only)'
        )

    def handle(self, *args, **options):
        strategy = options['strategy']
        new_count = options['new_count']
        bestseller_count = options['bestseller_count']
        gamme_count = options['gamme_count']
        dry_run = options['dry_run']

        if dry_run:
            self.stdout.write(self.style.WARNING('🔍 DRY RUN MODE - No changes will be saved'))

        # Get all active products
        all_products = Product.objects.filter(is_active=True)
        total_products = all_products.count()

        self.stdout.write(f'\n📊 Found {total_products} active products')
        self.stdout.write(f'Strategy: {strategy}\n')

        # Reset all flags first
        if not dry_run:
            all_products.update(
                is_new=False,
                is_best_seller=False,
                is_gamme=False
            )
            self.stdout.write(self.style.SUCCESS('✅ Reset all product flags'))

        # Strategy 1: SMART - Based on creation date and category distribution
        if strategy == 'smart':
            self._smart_strategy(all_products, new_count, bestseller_count, gamme_count, dry_run)
        
        # Strategy 2: RANDOM - Completely random selection
        elif strategy == 'random':
            self._random_strategy(all_products, new_count, bestseller_count, gamme_count, dry_run)
        
        # Strategy 3: RECENT - Mark most recent products
        elif strategy == 'recent':
            self._recent_strategy(all_products, new_count, bestseller_count, gamme_count, dry_run)

        # Summary
        if not dry_run:
            new_products = Product.objects.filter(is_new=True).count()
            bestsellers = Product.objects.filter(is_best_seller=True).count()
            gamme = Product.objects.filter(is_gamme=True).count()

            self.stdout.write(self.style.SUCCESS(f'\n✨ Summary:'))
            self.stdout.write(f'  • New Products: {new_products}')
            self.stdout.write(f'  • Best Sellers: {bestsellers}')
            self.stdout.write(f'  • Featured (Gamme): {gamme}')
        else:
            self.stdout.write(self.style.WARNING('\n⚠️  This was a dry run. No changes were made.'))
            self.stdout.write('Run without --dry-run to apply changes.')

    def _smart_strategy(self, products, new_count, bestseller_count, gamme_count, dry_run):
        """Intelligent selection based on recent additions and category diversity"""
        self.stdout.write(self.style.SUCCESS('\n🧠 Using SMART strategy...'))

        # 1. Mark newest products as "New"
        newest_products = products.order_by('-created_at')[:new_count]
        for product in newest_products:
            if not dry_run:
                product.is_new = True
                product.new_until = timezone.now() + timedelta(days=30)
                product.save()
            self.stdout.write(f'  ✅ NEW: {product.name}')

        # 2. Select bestsellers from different categories (diverse selection)
        categories = products.values_list('category', flat=True).distinct()
        bestsellers_per_category = max(1, bestseller_count // len(categories))
        
        bestseller_products = []
        for category_id in categories:
            category_products = products.filter(category_id=category_id).order_by('?')[:bestsellers_per_category]
            bestseller_products.extend(category_products)
        
        # Limit to requested count
        bestseller_products = bestseller_products[:bestseller_count]
        
        for product in bestseller_products:
            if not dry_run:
                product.is_best_seller = True
                product.save()
            self.stdout.write(f'  🌟 BESTSELLER: {product.name}')

        # 3. Select featured products (gamme) - mix of recent and random
        recent_gamme = products.order_by('-created_at')[:gamme_count // 2]
        random_gamme = products.order_by('?')[:gamme_count - len(recent_gamme)]
        gamme_products = list(recent_gamme) + list(random_gamme)

        for product in gamme_products[:gamme_count]:
            if not dry_run:
                product.is_gamme = True
                product.save()
            self.stdout.write(f'  ⭐ GAMME: {product.name}')

    def _random_strategy(self, products, new_count, bestseller_count, gamme_count, dry_run):
        """Completely random selection"""
        self.stdout.write(self.style.SUCCESS('\n🎲 Using RANDOM strategy...'))

        # Randomly select products for each category
        new_products = products.order_by('?')[:new_count]
        bestseller_products = products.order_by('?')[:bestseller_count]
        gamme_products = products.order_by('?')[:gamme_count]

        for product in new_products:
            if not dry_run:
                product.is_new = True
                product.new_until = timezone.now() + timedelta(days=30)
                product.save()
            self.stdout.write(f'  ✅ NEW: {product.name}')

        for product in bestseller_products:
            if not dry_run:
                product.is_best_seller = True
                product.save()
            self.stdout.write(f'  🌟 BESTSELLER: {product.name}')

        for product in gamme_products:
            if not dry_run:
                product.is_gamme = True
                product.save()
            self.stdout.write(f'  ⭐ GAMME: {product.name}')

    def _recent_strategy(self, products, new_count, bestseller_count, gamme_count, dry_run):
        """Mark most recently added products"""
        self.stdout.write(self.style.SUCCESS('\n📅 Using RECENT strategy...'))

        recent_products = products.order_by('-created_at')

        # New products: most recent
        new_products = recent_products[:new_count]
        for product in new_products:
            if not dry_run:
                product.is_new = True
                product.new_until = timezone.now() + timedelta(days=30)
                product.save()
            self.stdout.write(f'  ✅ NEW: {product.name}')

        # Bestsellers: next batch of recent products
        bestseller_products = recent_products[new_count:new_count + bestseller_count]
        for product in bestseller_products:
            if not dry_run:
                product.is_best_seller = True
                product.save()
            self.stdout.write(f'  🌟 BESTSELLER: {product.name}')

        # Gamme: next batch
        gamme_products = recent_products[new_count + bestseller_count:new_count + bestseller_count + gamme_count]
        for product in gamme_products:
            if not dry_run:
                product.is_gamme = True
                product.save()
            self.stdout.write(f'  ⭐ GAMME: {product.name}')