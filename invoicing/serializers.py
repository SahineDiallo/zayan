from rest_framework import serializers

from .models import InvoiceDocument, InvoiceItem, DocumentStatus


class InvoiceItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = InvoiceItem
        fields = ["id", "description", "quantity", "unit_price", "line_total"]
        read_only_fields = ["line_total"]


class InvoiceItemWriteSerializer(serializers.ModelSerializer):
    """No `document` field — the parent InvoiceDocumentSerializer assigns it
    after creating the document, same reasoning as OrderItem being nested
    under Order rather than posted standalone."""

    class Meta:
        model = InvoiceItem
        fields = ["description", "quantity", "unit_price"]


class InvoiceDocumentSerializer(serializers.ModelSerializer):
    items = InvoiceItemSerializer(many=True, read_only=True)
    pdf_url = serializers.SerializerMethodField()

    class Meta:
        model = InvoiceDocument
        fields = [
            "id", "vendor", "document_type", "number", "status",
            "client_name", "client_phone", "client_email", "client_address",
            "issue_date", "due_date", "validity_days",
            "tva_rate", "subtotal_ht", "tva_amount", "total_ttc",
            "notes", "converted_from", "credits_document", "paid_at",
            "pdf_url", "items", "created_at",
        ]
        read_only_fields = [
            "id", "number", "subtotal_ht", "tva_amount", "total_ttc",
            "converted_from", "credits_document", "paid_at", "pdf_url", "created_at",
        ]

    def get_pdf_url(self, obj):
        if not obj.pdf_file:
            return None
        request = self.context.get("request")
        url = obj.pdf_file.url
        return request.build_absolute_uri(url) if request else url


class InvoiceDocumentCreateSerializer(serializers.ModelSerializer):
    """Accepts nested line items on create/update — the vendor is assigned
    by the view (mirrors ExpenseViewSet's _vendor_from_request pattern),
    never trusted from the client body."""

    items = InvoiceItemWriteSerializer(many=True)

    class Meta:
        model = InvoiceDocument
        fields = [
            "id", "document_type", "client_name", "client_phone", "client_email", "client_address",
            "issue_date", "due_date", "validity_days", "tva_rate", "notes", "items",
        ]
        read_only_fields = ["id"]

    def validate_items(self, value):
        if not value:
            raise serializers.ValidationError("Ajoutez au moins une ligne.")
        return value

    def create(self, validated_data):
        items_data = validated_data.pop("items")
        vendor = validated_data.pop("vendor")
        document = InvoiceDocument.objects.create(vendor=vendor, **validated_data)
        for item_data in items_data:
            InvoiceItem.objects.create(document=document, **item_data)
        document.recompute_totals()
        return document

    def update(self, instance, validated_data):
        # Only a DRAFT document can still be edited — once sent, its numbers
        # are a legal record and shouldn't silently drift.
        if instance.status != DocumentStatus.DRAFT:
            raise serializers.ValidationError("Seul un document en brouillon peut être modifié.")
        items_data = validated_data.pop("items", None)
        for attr, value in validated_data.items():
            setattr(instance, attr, value)
        instance.save()
        if items_data is not None:
            instance.items.all().delete()
            for item_data in items_data:
                InvoiceItem.objects.create(document=instance, **item_data)
        instance.recompute_totals()
        return instance
