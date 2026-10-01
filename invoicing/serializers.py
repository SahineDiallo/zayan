from rest_framework import serializers

from catalog.models import Product, ProductVariant

from .models import Client, InvoiceDocument, InvoiceItem, DocumentStatus


class ClientSerializer(serializers.ModelSerializer):
    class Meta:
        model = Client
        fields = ["id", "vendor", "name", "phone", "email", "address", "notes", "created_at"]
        read_only_fields = ["id", "vendor", "created_at"]

    def validate_phone(self, value):
        value = (value or "").strip()
        if not value:
            return value
        # vendor isn't resolved yet on create (the view sets it in
        # perform_create, after this validation runs) — the context carries
        # it explicitly for that case; on update, self.instance.vendor is
        # already known.
        vendor = self.context.get("vendor") or (self.instance.vendor if self.instance else None)
        if vendor is None:
            return value
        qs = Client.objects.filter(vendor=vendor, phone=value)
        if self.instance:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError("Un client avec ce numéro existe déjà.")
        return value


class InvoiceItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = InvoiceItem
        fields = [
            "id", "product", "variant", "description", "quantity", "unit_price",
            "discount_type", "discount_value", "line_total",
        ]
        read_only_fields = ["line_total"]


class InvoiceItemWriteSerializer(serializers.ModelSerializer):
    """No `document` field — the parent InvoiceDocumentSerializer assigns it
    after creating the document, same reasoning as OrderItem being nested
    under Order rather than posted standalone.

    `product`/`variant` are optional — a line can stay free-text (e.g. a
    delivery fee with nothing to pick from the catalog) — but when given,
    ownership is checked in InvoiceDocumentCreateSerializer.validate_items,
    since that's where the vendor instance is already in scope.
    """

    product = serializers.PrimaryKeyRelatedField(queryset=Product.objects.all(), required=False, allow_null=True)
    variant = serializers.PrimaryKeyRelatedField(queryset=ProductVariant.objects.all(), required=False, allow_null=True)

    class Meta:
        model = InvoiceItem
        fields = ["product", "variant", "description", "quantity", "unit_price", "discount_type", "discount_value"]


class InvoiceDocumentSerializer(serializers.ModelSerializer):
    items = InvoiceItemSerializer(many=True, read_only=True)
    pdf_url = serializers.SerializerMethodField()

    class Meta:
        model = InvoiceDocument
        fields = [
            "id", "vendor", "document_type", "number", "status", "client",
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
    client = serializers.PrimaryKeyRelatedField(queryset=Client.objects.all(), required=False, allow_null=True)

    class Meta:
        model = InvoiceDocument
        fields = [
            "id", "document_type", "client", "client_name", "client_phone", "client_email", "client_address",
            "issue_date", "due_date", "validity_days", "tva_rate", "notes", "items",
        ]
        read_only_fields = ["id"]

    def validate_client(self, value):
        vendor = self.context.get("vendor")
        if value is not None and vendor is not None and value.vendor_id != vendor.id:
            raise serializers.ValidationError("Ce client n'appartient pas à votre boutique.")
        return value

    def validate_items(self, value):
        if not value:
            raise serializers.ValidationError("Ajoutez au moins une ligne.")
        vendor = self.context.get("vendor")
        if vendor is not None:
            for item in value:
                product = item.get("product")
                variant = item.get("variant")
                if product and product.vendor_id != vendor.id:
                    raise serializers.ValidationError("Vous ne pouvez facturer que vos propres produits.")
                if variant and variant.product.vendor_id != vendor.id:
                    raise serializers.ValidationError("Vous ne pouvez facturer que vos propres produits.")
                if variant and product and variant.product_id != product.id:
                    raise serializers.ValidationError("La variante sélectionnée n'appartient pas à ce produit.")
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
