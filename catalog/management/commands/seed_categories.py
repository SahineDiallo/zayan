from django.core.management.base import BaseCommand
from catalog.models import Category


class Command(BaseCommand):
    help = "Populates the database with cosmetic categories hierarchy (3 levels)"

    def add_arguments(self, parser):
        parser.add_argument(
            "--clear",
            action="store_true",
            help="Clear existing categories before seeding",
        )

    def handle(self, *args, **options):
        clear_existing = options.get("clear", False)

        data = {
            "Soins du Visage": {
                "Hydratation & Soins": [
                    "Crèmes hydratantes",
                    "BB & CC crèmes",
                    "Huiles pour le visage",
                    "Brumes & essences",
                    "Crèmes de nuit",
                    "Crèmes pour le cou",
                ],
                "Nettoyage du Visage": [
                    "Nettoyants visage",
                    "Exfoliants",
                    "Démaquillants",
                    "Lingettes nettoyantes",
                    "Toniques",
                ],
                "Soins & Traitements": [
                    "Sérums visage",
                    "Soins anti-âge",
                    "Soins anti-acné",
                    "Peelings visage",
                    "Cosméceutique",
                    "Éclat",
                    "Vitamine C",
                ],
                "Masques": ["Masques visage", "Masques tissu", "Masques yeux"],
                "Contour des Yeux": [
                    "Crèmes contour des yeux",
                    "Soins yeux",
                ],
                "Protection Solaire Visage": [
                    "Crèmes solaires visage",
                    "Soins après-soleil",
                    "Autobronzants visage",
                ],
            },
            "Maquillage": {
                "Teint": [
                    "Fond de teint",
                    "Correcteurs",
                    "Poudres",
                    "Blush",
                    "Bronzer",
                    "Highlighter",
                    "Bases de maquillage",
                    "Sprays fixants",
                    "Poudre & anti-cernes",
                ],
                "Yeux": [
                    "Mascara",
                    "Eyeliner",
                    "Produits sourcils",
                    "Faux cils",
                ],
                "Lèvres": [
                    "Rouges à lèvres",
                    "Gloss",
                    "Crayons à lèvres",
                    "Baumes à lèvres",
                ],
                "Ongles": [
                    "Vernis à ongles",
                    "Dissolvants",
                    "Accessoires ongles",
                ],
            },
            "Bain & Corps": {
                "Bain & Douche": [
                    "Gels douche",
                    "Savons liquides",
                    "Bains moussants",
                    "Gommages corps",
                ],
                "Soins du Corps": [
                    "Laits corporels",
                    "Huiles pour le corps",
                    "Crèmes mains & pieds",
                ],
                "Hygiène": [
                    "Déodorants",
                    "Antitranspirants",
                    "Hygiène féminine",
                ],
                "Protection Solaire Corps": [
                    "Crèmes solaires corps",
                    "Soins après-soleil",
                    "Autobronzants corps",
                ],
                "Parfumerie": [
                    "Parfums",
                    "Parfums maison",
                    "Formats voyage",
                ],
            },
            "Produits Cheveux": {
                "Lavage": [
                    "Shampoings",
                    "Après-shampoings",
                    "Co-wash",
                    "Shampoings secs",
                ],
                "Soins Capillaires": [
                    "Masques capillaires",
                    "Huiles capillaires",
                    "Sérums capillaires",
                    "Soins anti-chute",
                    "Soins cuir chevelu",
                ],
                "Coiffage": [
                    "Gels coiffants",
                    "Crèmes coiffantes",
                    "Mousses coiffantes",
                    "Cires & pommades",
                    "Sprays fixants",
                    "Activateurs de boucles",
                ],
                "Outils & Accessoires": [
                    "Brosses",
                    "Peignes",
                    "Sèche-cheveux",
                    "Lisseurs",
                    "Fers à friser",
                    "Accessoires cheveux",
                ],
                "Perruques & Extensions": [
                    "Perruques",
                    "Tissages",
                    "Postiches",
                ],
            },
        }

        self.stdout.write(self.style.MIGRATE_HEADING("🌱 Starting Category Population (3 levels)..."))

        # Clear existing categories if requested
        if clear_existing:
            deleted_count, _ = Category.objects.all().delete()
            self.stdout.write(
                self.style.WARNING(f"🗑️  Cleared {deleted_count} existing categories")
            )

        total_level1 = 0  # Parent categories (e.g., "Soins du Visage")
        total_level2 = 0  # Subcategories (e.g., "Hydratation & Soins")
        total_level3 = 0  # Product types (e.g., "Crèmes hydratantes")

        for level1_name, level2_dict in data.items():
            # 1. Create LEVEL 1 (Parent Category)
            try:
                level1_cat, created = Category.objects.get_or_create(
                    name=level1_name,
                    defaults={
                        "description": f"Catégorie principale: {level1_name}",
                        "is_active": True,
                    },
                )

                if created:
                    self.stdout.write(
                        self.style.SUCCESS(f"✅ Level 1: {level1_cat.name}")
                    )
                else:
                    self.stdout.write(
                        self.style.NOTICE(f"📝 Existing Level 1: {level1_cat.name}")
                    )

                total_level1 += 1

                # 2. Create LEVEL 2 (Subcategories)
                for level2_name, level3_list in level2_dict.items():
                    try:
                        level2_cat, sub_created = Category.objects.get_or_create(
                            name=level2_name,
                            parent=level1_cat,  # Link to Level 1
                            defaults={
                                "description": f"Sous-catégorie: {level2_name}",
                                "is_active": True,
                            },
                        )

                        if sub_created:
                            self.stdout.write(
                                f"   └─ {self.style.SUCCESS('↳')} Level 2: {level2_cat.name}"
                            )
                        else:
                            self.stdout.write(
                                f"   └─ {self.style.NOTICE('=')} Existing Level 2: {level2_cat.name}"
                            )

                        total_level2 += 1

                        # 3. Create LEVEL 3 (Product Types)
                        for level3_name in level3_list:
                            try:
                                level3_cat, product_created = Category.objects.get_or_create(
                                    name=level3_name,
                                    parent=level2_cat,  # Link to Level 2
                                    defaults={
                                        "description": f"Type de produit: {level3_name}",
                                        "is_active": True,
                                    },
                                )

                                if product_created:
                                    self.stdout.write(
                                        f"       └─ {self.style.SUCCESS('•')} Level 3: {level3_cat.name}"
                                    )
                                else:
                                    self.stdout.write(
                                        f"       └─ {self.style.NOTICE('=')} Existing Level 3: {level3_cat.name}"
                                    )

                                total_level3 += 1

                            except Exception as e:
                                self.stdout.write(
                                    self.style.ERROR(
                                        f"❌ Error creating Level 3 '{level3_name}' under '{level2_name}': {e}"
                                    )
                                )

                    except Exception as e:
                        self.stdout.write(
                            self.style.ERROR(f"❌ Error creating Level 2 '{level2_name}' under '{level1_name}': {e}")
                        )
                        continue

            except Exception as e:
                self.stdout.write(
                    self.style.ERROR(f"❌ Error creating Level 1 '{level1_name}': {e}")
                )
                continue

        # Summary
        self.stdout.write("\n" + "=" * 50)
        self.stdout.write(self.style.SUCCESS("🎉 3-Level Categories population complete!"))
        self.stdout.write(
            self.style.SUCCESS(f"📊 Level 1 (Parents): {total_level1}")
        )
        self.stdout.write(
            self.style.SUCCESS(f"📊 Level 2 (Subcategories): {total_level2}")
        )
        self.stdout.write(
            self.style.SUCCESS(f"📊 Level 3 (Product Types): {total_level3}")
        )
        self.stdout.write(
            self.style.SUCCESS(
                f"📊 Total Categories: {total_level1 + total_level2 + total_level3}"
            )
        )
        self.stdout.write("=" * 50)
        self.stdout.write("\nYou can now check /admin or use the API.")