"""Reprise des anciens modèles de site : chaque boutique reçoit un accueil
publié dans le thème le plus proche, avec son titre, ses bannières, ses
produits en vedette et ses témoignages (spec §10). Aucun site ne change de
contenu, seulement d'allure."""

from django.db import migrations
from django.utils import timezone


def forward(apps, schema_editor):
    from storefront.legacy import legacy_document

    Vendor = apps.get_model("vendors", "Vendor")
    Page = apps.get_model("storefront", "StorefrontPage")
    models = {
        "Banner": apps.get_model("vendors", "VendorBanner"),
        "Testimonial": apps.get_model("vendors", "VendorTestimonial"),
        "Image": apps.get_model("storefront", "StorefrontImage"),
    }
    done = set(Page.objects.values_list("vendor_id", flat=True))
    now = timezone.now()
    for vendor in Vendor.objects.exclude(pk__in=done):
        document = legacy_document(vendor, **models)
        Page.objects.create(vendor_id=vendor.pk, draft=document, published=document, published_at=now)


def backward(apps, schema_editor):
    apps.get_model("storefront", "StorefrontPage").objects.all().delete()
    apps.get_model("storefront", "StorefrontImage").objects.all().delete()


class Migration(migrations.Migration):
    dependencies = [
        ("storefront", "0001_initial"),
        ("vendors", "0028_assistant_usage"),
        ("catalog", "0031_order_catalog_ord_payment_4c323c_idx_and_more"),
    ]

    operations = [migrations.RunPython(forward, backward)]
