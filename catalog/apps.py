from django.apps import AppConfig


class CatalogConfig(AppConfig):
    name = 'catalog'

    def ready(self):
        from django.apps import apps
        from django.db.models import ImageField

        from catalog.signals import connect_image_compression

        for model in apps.get_models():
            if any(isinstance(f, ImageField) for f in model._meta.get_fields()):
                connect_image_compression(model)
