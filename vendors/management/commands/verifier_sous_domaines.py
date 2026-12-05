"""Boutiques dont le slug ne peut pas servir de sous-domaine.

    python manage.py verifier_sous_domaines             # liste, sans rien modifier
    python manage.py verifier_sous_domaines --corriger  # leur donne un slug valide

Chaque boutique a son site sur son sous-domaine ({slug}.zayan-sn.com) : le
slug doit être un nom DNS valide (pas de tiret bas) et ne pas être un nom
réservé (www, marchands…). Les nouvelles boutiques reçoivent toujours un slug
valide ; cette commande corrige celles créées avant.

Changer un slug change l'adresse de la boutique : les liens déjà partagés vers
l'ancienne adresse ne mènent plus à la boutique. La commande affiche l'ancienne
et la nouvelle adresse de chaque boutique corrigée, pour prévenir le marchand.
"""
from django.core.management.base import BaseCommand
from django.db import transaction

from vendors.models import Vendor
from vendors.subdomains import is_valid_shop_subdomain, unique_shop_slug


class Command(BaseCommand):
    help = "Liste (ou corrige avec --corriger) les boutiques dont le slug ne peut pas servir de sous-domaine."

    def add_arguments(self, parser):
        parser.add_argument(
            "--corriger",
            action="store_true",
            help="Remplace chaque slug invalide par un slug valide et libre.",
        )

    def handle(self, *args, **options):
        invalid = [v for v in Vendor.objects.order_by("name") if not is_valid_shop_subdomain(v.slug)]
        if not invalid:
            self.stdout.write(self.style.SUCCESS("Toutes les boutiques ont un slug valide comme sous-domaine."))
            return

        fix = options["corriger"]
        self.stdout.write(
            f"{len(invalid)} boutique(s) {'corrigée(s)' if fix else 'sans sous-domaine possible'} :"
        )
        with transaction.atomic():
            for vendor in invalid:
                # Calculé une boutique après l'autre : un slug attribué juste
                # avant compte comme pris (pas de doublon entre deux corrections).
                new_slug = unique_shop_slug(vendor.name, exclude_pk=vendor.pk)
                self.stdout.write(
                    f"  - {vendor.name} [{vendor.get_status_display()}] : "
                    f"« {vendor.slug} » → {'nouveau' if fix else 'proposé'} « {new_slug} »"
                )
                if fix:
                    vendor.slug = new_slug
                    vendor.save(update_fields=["slug", "updated_at"])

        if not fix:
            self.stdout.write("Rien n'a été modifié. Pour appliquer : --corriger")
