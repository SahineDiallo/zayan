from django.contrib import admin

from .models import StorefrontImage, StorefrontPage


@admin.register(StorefrontPage)
class StorefrontPageAdmin(admin.ModelAdmin):
    list_display = ("vendor", "draft_version", "published_at")
    search_fields = ("vendor__name", "vendor__slug")
    readonly_fields = ("draft_version", "published_at", "published_by")


@admin.register(StorefrontImage)
class StorefrontImageAdmin(admin.ModelAdmin):
    list_display = ("vendor", "image", "width", "height", "created_at")
    search_fields = ("vendor__name",)
