"""Liste les boutiques dont le slug ne peut pas servir de sous-domaine.

    python manage.py verifier_sous_domaines

Une boutique dans ce cas reste joignable à zayan-sn.com/boutiques/{slug} :
rien ne casse, elle n'a simplement pas de sous-domaine. La commande ne modifie
rien : changer un slug change l'adresse de la boutique (liens déjà partagés,
pages déjà indexées). Le slug proposé est celui qu'aurait une boutique créée
aujourd'hui sous ce nom ; s'il convient, le changer dans l'administration.
"""
from django.core.management.base import BaseCommand

from vendors.models import Vendor
from vendors.subdomains import is_valid_shop_subdomain, unique_shop_slug


class Command(BaseCommand):
    help = "Liste les boutiques dont le slug ne peut pas servir de sous-domaine (aucune modification)."

    def handle(self, *args, **options):
        invalid = [v for v in Vendor.objects.order_by("name") if not is_valid_shop_subdomain(v.slug)]
        if not invalid:
            self.stdout.write(self.style.SUCCESS("Toutes les boutiques ont un slug valide comme sous-domaine."))
            return

        self.stdout.write(f"{len(invalid)} boutique(s) sans sous-domaine possible :")
        for vendor in invalid:
            suggestion = unique_shop_slug(vendor.name, exclude_pk=vendor.pk)
            self.stdout.write(
                f"  - {vendor.name} [{vendor.get_status_display()}] : "
                f"« {vendor.slug} » → proposé « {suggestion} »"
            )
