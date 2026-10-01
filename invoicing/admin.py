from django.contrib import admin

from .models import Client, InvoiceDocument, InvoiceItem


class InvoiceItemInline(admin.TabularInline):
    model = InvoiceItem
    extra = 0
    readonly_fields = ("line_total",)


@admin.register(Client)
class ClientAdmin(admin.ModelAdmin):
    list_display = ("name", "vendor", "phone", "email")
    search_fields = ("name", "phone", "vendor__name")


@admin.register(InvoiceDocument)
class InvoiceDocumentAdmin(admin.ModelAdmin):
    list_display = ("number", "vendor", "document_type", "client_name", "status", "total_ttc", "issue_date")
    list_filter = ("document_type", "status")
    search_fields = ("number", "client_name", "vendor__name")
    readonly_fields = ("number", "subtotal_ht", "tva_amount", "total_ttc", "pdf_file")
    inlines = [InvoiceItemInline]
