from django.db.models import Sum, Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from vendors.access import VendorPermission, require_vendor_access
from vendors.models import Vendor

from .models import Client, InvoiceDocument, DocumentStatus, DocumentType
from .serializers import ClientSerializer, InvoiceDocumentSerializer, InvoiceDocumentCreateSerializer
from .services.pdf import generate_pdf


class ClientViewSet(viewsets.ModelViewSet):
    """A vendor's billing address book, reused across invoices/proformas.
    Same vendor-scoping and permission reuse as InvoiceDocumentViewSet."""

    serializer_class = ClientSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        qs = Client.objects.filter(vendor__staff__user=self.request.user).distinct()
        vendor_id = self.request.query_params.get("vendor")
        if vendor_id:
            qs = qs.filter(vendor_id=vendor_id)
        search = self.request.query_params.get("search")
        if search:
            qs = qs.filter(Q(name__icontains=search) | Q(phone__icontains=search))
        return qs

    def _vendor_from_request(self, data):
        vendor_id = data.get("vendor")
        if not vendor_id:
            raise ValidationError({"vendor": "Ce champ est requis."})
        vendor = get_object_or_404(Vendor, pk=vendor_id)
        require_vendor_access(self.request.user, vendor, VendorPermission.ORDERS)
        return vendor

    def perform_create(self, serializer):
        vendor = self._vendor_from_request(self.request.data)
        serializer.save(vendor=vendor)

    def perform_update(self, serializer):
        require_vendor_access(self.request.user, serializer.instance.vendor, VendorPermission.ORDERS)
        serializer.save()

    def perform_destroy(self, instance):
        require_vendor_access(self.request.user, instance.vendor, VendorPermission.ORDERS)
        instance.delete()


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
            vendor__staff__user=self.request.user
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
        serializer.save(vendor=vendor)

    def perform_update(self, serializer):
        require_vendor_access(self.request.user, serializer.instance.vendor, VendorPermission.ORDERS)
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
        if document.status != DocumentStatus.DRAFT:
            raise ValidationError("Ce document n'est plus en brouillon.")
        document.status = DocumentStatus.SENT
        document.save(update_fields=["status", "updated_at"])
        return Response(InvoiceDocumentSerializer(document, context={"request": request}).data)

    @action(detail=True, methods=["post"])
    def mark_paid(self, request, pk=None):
        document = self.get_object()
        require_vendor_access(request.user, document.vendor, VendorPermission.ORDERS)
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
