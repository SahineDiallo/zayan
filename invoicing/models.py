import uuid
from datetime import date

from django.core.validators import MinValueValidator
from django.db import models


class TimeStampedModel(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        abstract = True


class DocumentType(models.TextChoices):
    INVOICE = "INVOICE", "Facture"
    PROFORMA = "PROFORMA", "Devis proforma"
    CREDIT_NOTE = "CREDIT_NOTE", "Avoir"


class DocumentStatus(models.TextChoices):
    DRAFT = "DRAFT", "Brouillon"
    SENT = "SENT", "Envoyée"
    PAID = "PAID", "Payée"
    OVERDUE = "OVERDUE", "En retard"
    CANCELLED = "CANCELLED", "Annulée"
    # Proforma-only statuses — an invoice never sits in these.
    ACCEPTED = "ACCEPTED", "Acceptée"
    CONVERTED = "CONVERTED", "Convertie en facture"


# Senegal's standard TVA rate. Kept as a constant rather than per-document
# input for v1 — every line is taxed at the same rate, no exonerated items yet.
DEFAULT_TVA_RATE = 18


class Client(TimeStampedModel):
    """A vendor's billing address book — distinct from catalog.Order's
    customer_name/phone (a marketplace buyer), since an invoicing client is
    often a B2B account (a hotel, a spa) that may never place a storefront
    order at all. Reusable across many invoices/proformas."""

    vendor = models.ForeignKey("vendors.Vendor", on_delete=models.CASCADE, related_name="clients")
    name = models.CharField(max_length=200)
    phone = models.CharField(max_length=20, blank=True)
    email = models.EmailField(blank=True)
    address = models.CharField(max_length=255, blank=True)
    notes = models.TextField(blank=True)

    class Meta:
        verbose_name = "Client"
        verbose_name_plural = "Clients"
        ordering = ["name"]

    def __str__(self):
        return self.name


class InvoiceDocument(TimeStampedModel):
    """A financial document a vendor issues to a client: an invoice, a
    proforma quote, or a credit note.

    `client` optionally points at a saved Client (the address book), but the
    client_name/phone/email/address fields below are always the source of
    truth for what's actually printed — a snapshot taken when the document
    is created, same reasoning as catalog.OrderItem snapshotting
    product_name/unit_price at time of purchase. Editing a Client later
    never silently changes a document that already references it.
    """

    vendor = models.ForeignKey("vendors.Vendor", on_delete=models.CASCADE, related_name="invoice_documents")
    document_type = models.CharField(max_length=15, choices=DocumentType.choices, default=DocumentType.INVOICE)
    number = models.CharField(max_length=30, unique=True, editable=False)
    status = models.CharField(max_length=15, choices=DocumentStatus.choices, default=DocumentStatus.DRAFT)

    client = models.ForeignKey(
        Client, on_delete=models.SET_NULL, null=True, blank=True, related_name="documents"
    )
    client_name = models.CharField(max_length=200)
    client_phone = models.CharField(max_length=20, blank=True)
    client_email = models.EmailField(blank=True)
    client_address = models.CharField(max_length=255, blank=True)

    issue_date = models.DateField(default=date.today)
    due_date = models.DateField(null=True, blank=True)
    # Proforma-only: how many days the quoted price stands. Unused on invoices.
    validity_days = models.PositiveIntegerField(null=True, blank=True)

    tva_rate = models.DecimalField(max_digits=5, decimal_places=2, default=DEFAULT_TVA_RATE)
    subtotal_ht = models.DecimalField(max_digits=12, decimal_places=2, default=0, editable=False)
    tva_amount = models.DecimalField(max_digits=12, decimal_places=2, default=0, editable=False)
    total_ttc = models.DecimalField(max_digits=12, decimal_places=2, default=0, editable=False)

    notes = models.TextField(blank=True)

    # An invoice created by converting a proforma keeps a pointer back to it.
    converted_from = models.ForeignKey(
        "self", on_delete=models.SET_NULL, null=True, blank=True, related_name="conversions"
    )
    # The proforma/invoice a credit note reverses, when applicable.
    credits_document = models.ForeignKey(
        "self", on_delete=models.SET_NULL, null=True, blank=True, related_name="credit_notes"
    )

    paid_at = models.DateTimeField(null=True, blank=True)
    pdf_file = models.FileField(upload_to="invoices/%Y/%m/", null=True, blank=True, editable=False)

    class Meta:
        verbose_name = "Document de facturation"
        verbose_name_plural = "Documents de facturation"
        ordering = ["-issue_date", "-created_at"]

    def _prefix(self):
        return {
            DocumentType.INVOICE: "FAC",
            DocumentType.PROFORMA: "PRO",
            DocumentType.CREDIT_NOTE: "AVO",
        }[self.document_type]

    def save(self, *args, **kwargs):
        if not self.number:
            year = self.issue_date.year if self.issue_date else date.today().year
            prefix = self._prefix()
            # Sequential-looking, per type per year — a real fiscal document
            # number can't tolerate the random-suffix-on-collision approach
            # Order.order_number uses, so this counts existing rows instead.
            # A tiny race window exists between the count and the save(); the
            # unique constraint on `number` turns any collision into an
            # IntegrityError instead of a silent duplicate.
            count = InvoiceDocument.objects.filter(
                document_type=self.document_type, issue_date__year=year
            ).count()
            self.number = f"{prefix}-{year}-{str(count + 1).zfill(3)}"
        super().save(*args, **kwargs)

    def recompute_totals(self):
        items = list(self.items.all())
        subtotal = sum((i.line_total for i in items), start=type(items[0].line_total)(0)) if items else 0
        self.subtotal_ht = subtotal
        self.tva_amount = (subtotal * self.tva_rate / 100) if subtotal else 0
        self.total_ttc = self.subtotal_ht + self.tva_amount
        self.save(update_fields=["subtotal_ht", "tva_amount", "total_ttc", "updated_at"])

    def __str__(self):
        return f"{self.number} — {self.client_name}"


class DiscountType(models.TextChoices):
    NONE = "NONE", "Aucune remise"
    PERCENT = "PERCENT", "Pourcentage"
    AMOUNT = "AMOUNT", "Montant fixe"


class InvoiceItem(TimeStampedModel):
    document = models.ForeignKey(InvoiceDocument, on_delete=models.CASCADE, related_name="items")
    # Optional: a line can point at a real catalog product/variant (price and
    # description pre-filled from it client-side) or stay free-text (e.g. a
    # "Livraison" or service line with nothing to pick from the catalog).
    # PROTECT, not CASCADE — same reasoning as catalog.OrderItem: a deleted
    # product must never silently corrupt a legal document that already
    # references it.
    product = models.ForeignKey(
        "catalog.Product", on_delete=models.PROTECT, null=True, blank=True, related_name="invoice_items"
    )
    variant = models.ForeignKey(
        "catalog.ProductVariant", on_delete=models.PROTECT, null=True, blank=True, related_name="invoice_items"
    )
    description = models.CharField(max_length=255)
    quantity = models.DecimalField(max_digits=10, decimal_places=2, default=1, validators=[MinValueValidator(0)])
    unit_price = models.DecimalField(max_digits=10, decimal_places=2)

    discount_type = models.CharField(max_length=10, choices=DiscountType.choices, default=DiscountType.NONE)
    # Either a percentage (0-100) or a flat FCFA amount, depending on
    # discount_type — meaningless (and ignored) when discount_type is NONE.
    discount_value = models.DecimalField(max_digits=10, decimal_places=2, default=0)

    line_total = models.DecimalField(max_digits=12, decimal_places=2, editable=False)

    class Meta:
        verbose_name = "Ligne de document"
        verbose_name_plural = "Lignes de document"
        ordering = ["created_at"]

    def save(self, *args, **kwargs):
        gross = self.quantity * self.unit_price
        if self.discount_type == DiscountType.PERCENT:
            discount = gross * min(self.discount_value, 100) / 100
        elif self.discount_type == DiscountType.AMOUNT:
            discount = min(self.discount_value, gross)
        else:
            discount = 0
        self.line_total = gross - discount
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.description} x{self.quantity}"
