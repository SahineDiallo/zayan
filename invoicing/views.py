import json

from django.db.models import Sum, Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from catalog.models import Order, OrderChannel, PaymentMethod, PaymentStatus
from vendors.access import VendorPermission, my_vendor_ids, require_vendor_access
from vendors.entitlements import require_feature
from vendors.models import Vendor

from .models import Client, InvoiceDocument, DocumentStatus, DocumentType
from .serializers import ClientSerializer, InvoiceDocumentSerializer, InvoiceDocumentCreateSerializer
from .services.pdf import generate_pdf
from .services.import_clients import parse_uploaded_file, FIELD_CHOICES, guess_mapping, import_rows, ImportParseError


class ClientViewSet(viewsets.ModelViewSet):
    """A vendor's billing address book, reused across invoices/proformas.
    Same vendor-scoping and permission reuse as InvoiceDocumentViewSet."""

    serializer_class = ClientSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        qs = Client.objects.filter(vendor_id__in=my_vendor_ids(self.request.user)).distinct()
        vendor_id = self.request.query_params.get("vendor")
        if vendor_id:
            qs = qs.filter(vendor_id=vendor_id)
        search = self.request.query_params.get("search")
        if search:
            qs = qs.filter(Q(name__icontains=search) | Q(phone__icontains=search))
        return qs

    def get_serializer_context(self):
        # Resolved up front so ClientSerializer.validate_phone can check
        # per-vendor phone uniqueness during is_valid(), same reasoning as
        # InvoiceDocumentViewSet.get_serializer_context.
        context = super().get_serializer_context()
        if self.action == "create":
            context["vendor"] = self._vendor_from_request(self.request.data)
        return context

    def _vendor_from_request(self, data):
        if not hasattr(self, "_resolved_vendor"):
            vendor_id = data.get("vendor")
            if not vendor_id:
                raise ValidationError({"vendor": "Ce champ est requis."})
            vendor = get_object_or_404(Vendor, pk=vendor_id)
            require_vendor_access(self.request.user, vendor, VendorPermission.ORDERS)
            self._resolved_vendor = vendor
        return self._resolved_vendor

    def perform_create(self, serializer):
        vendor = self._vendor_from_request(self.request.data)
        require_feature(vendor, "clients_page")
        serializer.save(vendor=vendor)

    def perform_update(self, serializer):
        require_vendor_access(self.request.user, serializer.instance.vendor, VendorPermission.ORDERS)
        require_feature(serializer.instance.vendor, "clients_page")
        serializer.save()

    def perform_destroy(self, instance):
        require_vendor_access(self.request.user, instance.vendor, VendorPermission.ORDERS)
        instance.delete()

    @action(detail=True, methods=["get"])
    def orders(self, request, pk=None):
        """This client's full history: marketplace orders matched by phone
        (same caveat as OrderViewSet.clients — a shared phone number merges
        identity) plus any invoicing documents already linked to this exact
        Client row."""
        client = self.get_object()
        require_vendor_access(request.user, client.vendor, VendorPermission.ORDERS)

        orders_qs = Order.objects.none()
        if client.phone:
            orders_qs = Order.objects.filter(
                items__product__vendor=client.vendor, customer_phone=client.phone,
            ).filter(
                Q(payment_status=PaymentStatus.PAID)
                | Q(payment_method=PaymentMethod.CASH)
                | Q(channel=OrderChannel.POS)
            ).distinct().order_by("-created_at")

        orders_data = [
            {
                "order_number": o.order_number,
                "created_at": o.created_at,
                "status": o.status,
                "payment_method": o.payment_method,
                "total": o.total,
                "item_count": o.items.count(),
            }
            for o in orders_qs[:200]
        ]
        documents = client.documents.order_by("-issue_date", "-created_at")
        documents_data = InvoiceDocumentSerializer(documents, many=True, context={"request": request}).data

        return Response({
            "orders": orders_data,
            "orders_total_spent": sum((o.total for o in orders_qs), 0) if client.phone else 0,
            "documents": documents_data,
        })

    @action(detail=False, methods=["post"])
    def backfill_from_orders(self, request):
        """Creates a real Client row for every past marketplace buyer
        (by phone) who doesn't already have one — run once when a vendor
        first opens the unified Clients page, so every historical customer
        becomes an editable record with their own detail view. Idempotent:
        already-backfilled phones are skipped every time this runs again."""
        vendor = self._vendor_from_request(request.data)
        require_feature(vendor, "clients_page")

        existing_phones = set(
            Client.objects.filter(vendor=vendor).exclude(phone="").values_list("phone", flat=True)
        )
        rows = (
            Order.objects.filter(items__product__vendor=vendor)
            .filter(
                Q(payment_status=PaymentStatus.PAID)
                | Q(payment_method=PaymentMethod.CASH)
                | Q(channel=OrderChannel.POS)
            )
            .exclude(customer_phone="")
            .exclude(customer_phone__in=existing_phones)
            .order_by("-created_at")
            .values_list("customer_phone", "customer_name")
        )
        # Dedup in Python (not .distinct("customer_phone"), Postgres-only)
        # so this also runs against the sqlite test database — same
        # reasoning as OrderViewSet.clients' own name-per-phone lookup.
        name_by_phone = {}
        for phone, name in rows:
            name_by_phone.setdefault(phone, name)

        to_create = [
            Client(vendor=vendor, name=name or "Client", phone=phone)
            for phone, name in name_by_phone.items()
        ]
        if to_create:
            Client.objects.bulk_create(to_create)
        return Response({"created": len(to_create)})

    @action(detail=False, methods=["post"])
    def import_preview(self, request):
        """Step 1 of the import: parse the uploaded file and return its
        headers, a guessed field mapping, and the first few rows so the
        vendor can review before committing to anything."""
        vendor = self._vendor_from_request(request.data)
        uploaded_file = request.FILES.get("file")
        if not uploaded_file:
            raise ValidationError({"file": "Ce champ est requis."})
        try:
            headers, rows = parse_uploaded_file(uploaded_file)
        except ImportParseError as e:
            raise ValidationError({"file": str(e)})

        return Response({
            "vendor": str(vendor.id),
            "headers": headers,
            "mapping": guess_mapping(headers),
            "field_choices": [{"key": k, "label": l} for k, l in FIELD_CHOICES],
            "preview_rows": rows[:10],
            "total_rows": len(rows),
        })

    @action(detail=False, methods=["post"])
    def import_file(self, request):
        """Step 2: re-parses the same file with the vendor's confirmed/
        adjusted mapping and actually creates the Client rows. The file is
        re-uploaded (not cached server-side between steps) to keep this
        endpoint stateless — simplest option for a one-shot import flow."""
        vendor = self._vendor_from_request(request.data)
        require_feature(vendor, "clients_page")
        uploaded_file = request.FILES.get("file")
        if not uploaded_file:
            raise ValidationError({"file": "Ce champ est requis."})
        mapping_raw = request.data.get("mapping")
        if not mapping_raw:
            raise ValidationError({"mapping": "Ce champ est requis."})
        try:
            mapping = json.loads(mapping_raw) if isinstance(mapping_raw, str) else mapping_raw
        except (TypeError, ValueError):
            raise ValidationError({"mapping": "Format invalide."})
        if "name" not in mapping.values():
            raise ValidationError({"mapping": "Associez au moins une colonne au champ 'Nom du client'."})

        try:
            headers, rows = parse_uploaded_file(uploaded_file)
        except ImportParseError as e:
            raise ValidationError({"file": str(e)})

        summary = import_rows(vendor, headers, rows, mapping)
        return Response(summary)


class InvoiceDocumentViewSet(viewsets.ModelViewSet):
    """A vendor's invoices, proformas and credit notes. Reuses
    VendorPermission.ORDERS (a staff member who can manage orders can issue
    billing documents too) rather than adding a new VendorStaff flag/
    migration for a first version."""

    permission_classes = [IsAuthenticated]

    def get_serializer_class(self):
        if self.action in ("create", "update", "partial_update"):
            return InvoiceDocumentCreateSerializer
        return InvoiceDocumentSerializer

    def get_serializer_context(self):
        context = super().get_serializer_context()
        # Resolved up front (not just in perform_create/update) so
        # InvoiceDocumentCreateSerializer.validate_items can check that any
        # product/variant a line references actually belongs to this vendor
        # — ownership has to be checked before create()/update() run, not
        # after, or a cross-vendor product reference would already be saved.
        if self.action == "create":
            context["vendor"] = self._vendor_from_request(self.request.data)
        elif self.action in ("update", "partial_update") and self.kwargs.get(self.lookup_url_kwarg or self.lookup_field):
            context["vendor"] = self.get_object().vendor
        return context

    def get_queryset(self):
        qs = InvoiceDocument.objects.select_related("vendor").prefetch_related("items").filter(
            vendor_id__in=my_vendor_ids(self.request.user)
        ).distinct()
        vendor_id = self.request.query_params.get("vendor")
        if vendor_id:
            qs = qs.filter(vendor_id=vendor_id)
        doc_type = self.request.query_params.get("type")
        if doc_type:
            qs = qs.filter(document_type=doc_type)
        status_param = self.request.query_params.get("status")
        if status_param:
            qs = qs.filter(status=status_param)
        search = self.request.query_params.get("search")
        if search:
            qs = qs.filter(Q(number__icontains=search) | Q(client_name__icontains=search))
        return qs

    def _vendor_from_request(self, data):
        # Memoized: get_serializer_context (called during is_valid()) and
        # perform_create (called after) both need this per request — doing
        # the permission check and DB lookup twice would be harmless but
        # wasteful.
        if not hasattr(self, "_resolved_vendor"):
            vendor_id = data.get("vendor")
            if not vendor_id:
                raise ValidationError({"vendor": "Ce champ est requis."})
            vendor = get_object_or_404(Vendor, pk=vendor_id)
            require_vendor_access(self.request.user, vendor, VendorPermission.ORDERS)
            self._resolved_vendor = vendor
        return self._resolved_vendor

    def perform_create(self, serializer):
        vendor = self._vendor_from_request(self.request.data)
        require_feature(vendor, "invoicing")
        serializer.save(vendor=vendor)

    def perform_update(self, serializer):
        require_vendor_access(self.request.user, serializer.instance.vendor, VendorPermission.ORDERS)
        require_feature(serializer.instance.vendor, "invoicing")
        serializer.save()

    def perform_destroy(self, instance):
        require_vendor_access(self.request.user, instance.vendor, VendorPermission.ORDERS)
        if instance.status != DocumentStatus.DRAFT:
            raise ValidationError("Seul un document en brouillon peut être supprimé.")
        instance.delete()

    @action(detail=True, methods=["post"])
    def generate_pdf(self, request, pk=None):
        """(Re)generates the PDF for this document and saves it. Called
        once after creation and again any time the document is edited."""
        document = self.get_object()
        require_vendor_access(request.user, document.vendor, VendorPermission.ORDERS)
        pdf_file = generate_pdf(document)
        document.pdf_file.save(pdf_file.name, pdf_file, save=True)
        return Response(InvoiceDocumentSerializer(document, context={"request": request}).data)

    @action(detail=True, methods=["post"])
    def mark_sent(self, request, pk=None):
        document = self.get_object()
        require_vendor_access(request.user, document.vendor, VendorPermission.ORDERS)
        require_feature(document.vendor, "invoicing")
        if document.status != DocumentStatus.DRAFT:
            raise ValidationError("Ce document n'est plus en brouillon.")
        document.status = DocumentStatus.SENT
        document.save(update_fields=["status", "updated_at"])
        return Response(InvoiceDocumentSerializer(document, context={"request": request}).data)

    @action(detail=True, methods=["post"])
    def mark_paid(self, request, pk=None):
        document = self.get_object()
        require_vendor_access(request.user, document.vendor, VendorPermission.ORDERS)
        require_feature(document.vendor, "invoicing")
        if document.document_type == DocumentType.PROFORMA:
            raise ValidationError("Un devis proforma ne peut pas être marqué payé — convertissez-le d'abord en facture.")
        document.status = DocumentStatus.PAID
        document.paid_at = timezone.now()
        document.save(update_fields=["status", "paid_at", "updated_at"])
        return Response(InvoiceDocumentSerializer(document, context={"request": request}).data)

    @action(detail=True, methods=["post"])
    def accept(self, request, pk=None):
        """A proforma the client has verbally/manually agreed to."""
        document = self.get_object()
        require_vendor_access(request.user, document.vendor, VendorPermission.ORDERS)
        require_feature(document.vendor, "invoicing")
        if document.document_type != DocumentType.PROFORMA:
            raise ValidationError("Seul un devis proforma peut être accepté.")
        document.status = DocumentStatus.ACCEPTED
        document.save(update_fields=["status", "updated_at"])
        return Response(InvoiceDocumentSerializer(document, context={"request": request}).data)

    @action(detail=True, methods=["post"])
    def convert_to_invoice(self, request, pk=None):
        """Turns a proforma into a real invoice: a new INVOICE document with
        the same lines, its own sequential number, and a pointer back to the
        proforma it came from. The proforma itself is left as CONVERTED."""
        proforma = self.get_object()
        require_vendor_access(request.user, proforma.vendor, VendorPermission.ORDERS)
        require_feature(proforma.vendor, "invoicing")
        if proforma.document_type != DocumentType.PROFORMA:
            raise ValidationError("Seul un devis proforma peut être converti.")
        if proforma.status == DocumentStatus.CONVERTED:
            raise ValidationError("Ce devis a déjà été converti.")

        invoice = InvoiceDocument.objects.create(
            vendor=proforma.vendor,
            document_type=DocumentType.INVOICE,
            client_name=proforma.client_name,
            client_phone=proforma.client_phone,
            client_email=proforma.client_email,
            client_address=proforma.client_address,
            tva_rate=proforma.tva_rate,
            notes=proforma.notes,
            converted_from=proforma,
        )
        for item in proforma.items.all():
            invoice.items.create(
                description=item.description, quantity=item.quantity, unit_price=item.unit_price,
            )
        invoice.recompute_totals()

        proforma.status = DocumentStatus.CONVERTED
        proforma.save(update_fields=["status", "updated_at"])

        return Response(InvoiceDocumentSerializer(invoice, context={"request": request}).data, status=201)

    @action(detail=False, methods=["get"])
    def summary(self, request):
        """?vendor=<id> -> KPI cards for the Facturation page: this month's
        invoiced total, pending proformas, overdue amount."""
        vendor_id = request.query_params.get("vendor")
        vendor = get_object_or_404(Vendor, pk=vendor_id)
        require_vendor_access(request.user, vendor, VendorPermission.ORDERS)

        today = timezone.localdate()
        base = InvoiceDocument.objects.filter(vendor=vendor)

        month_invoiced = base.filter(
            document_type=DocumentType.INVOICE,
            issue_date__year=today.year, issue_date__month=today.month,
        ).exclude(status=DocumentStatus.CANCELLED).aggregate(total=Sum("total_ttc"))["total"] or 0

        pending_proformas = base.filter(document_type=DocumentType.PROFORMA, status=DocumentStatus.SENT)
        pending_count = pending_proformas.count()
        pending_value = pending_proformas.aggregate(total=Sum("total_ttc"))["total"] or 0

        overdue = base.filter(
            document_type=DocumentType.INVOICE, status=DocumentStatus.SENT, due_date__lt=today,
        )
        overdue_count = overdue.count()
        overdue_value = overdue.aggregate(total=Sum("total_ttc"))["total"] or 0

        return Response({
            "month_invoiced_total": month_invoiced,
            "pending_proforma_count": pending_count,
            "pending_proforma_value": pending_value,
            "overdue_count": overdue_count,
            "overdue_value": overdue_value,
            "has_legal_identity": bool(vendor.ninea or vendor.rccm),
        })
