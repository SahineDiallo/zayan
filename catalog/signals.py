"""Project-wide pre_save hook: compress every ImageField on every model.

Connected to Django's class_prepared signal in apps.py so it covers models
across all apps (catalog, vendors, accounts, ...) without each app needing
its own copy of this wiring.
"""
from django.db.models import ImageField
from django.db.models.signals import pre_save

from catalog.services.image_processing import compress_image_field


def _compress_image_fields(sender, instance, **kwargs):
    for field in sender._meta.get_fields():
        if isinstance(field, ImageField):
            compress_image_field(getattr(instance, field.name))


def connect_image_compression(model):
    pre_save.connect(_compress_image_fields, sender=model, weak=False)
