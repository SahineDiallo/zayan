import uuid
import random
import string
from django.db import models
from catalog.models import ProductVariant, TimeStampedModel

# Helper to generate a short code for the Order Number
def generate_short_code():
    return ''.join(random.choices(string.ascii_uppercase + string.digits, k=6))

class Order(TimeStampedModel):
    """
    Inherits 'id' (UUID), 'created_at', and 'updated_at' from TimeStampedModel
    """
    PAYMENT_STATUS_CHOICES = [
        ("pending", "En attente"),
        ("paid", "Payée"),
        ("failed", "Échouée"),
        ("cancelled", "Annulée"),
    ]

    PAYMENT_METHOD_CHOICES = [
        ("delivery", "Paiement à la livraison"),
        ("paydunya", "PayDunya"),
    ]

    order_number = models.CharField(
        max_length=30,
        unique=True,
        blank=True,
        null=True,
        verbose_name="Numéro de commande"
    )

    session_key = models.CharField(max_length=100, verbose_name="Clé de session")

    full_name = models.CharField(max_length=150, blank=True, null=True, verbose_name="Nom complet")
    phone = models.CharField(max_length=30, blank=True, null=True, verbose_name="Téléphone")

    total = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        default=0,
        verbose_name="Montant total (FCFA)"
    )

    payment_status = models.CharField(
        max_length=20,
        choices=PAYMENT_STATUS_CHOICES,
        default="pending",
        verbose_name="Statut du paiement"
    )

    payment_method = models.CharField(
        max_length=20,
        choices=PAYMENT_METHOD_CHOICES,
        blank=True,
        null=True,
        verbose_name="Méthode de paiement"
    )

    transaction_id = models.CharField(
        max_length=150,
        blank=True,
        null=True,
        verbose_name="Identifiant de transaction"
    )

    class Meta:
        ordering = ["-created_at"]
        verbose_name = "Commande"
        verbose_name_plural = "Commandes"

    def __str__(self):
        return self.order_number or f"Order {self.pk}"

    # 🔹 Génération du numéro (Updated for UUID)
    def generate_order_number(self):
        # Format: US-YYMMDD-X7Z9A2
        date_str = self.created_at.strftime('%y%m%d')
        return f"US-{date_str}-{generate_short_code()}"

    # 🔹 Sauvegarde propre
    def save(self, *args, **kwargs):
        creating = self.pk is None
        super().save(*args, **kwargs)

        if creating and not self.order_number:
            self.order_number = self.generate_order_number()
            super().save(update_fields=["order_number"])

    # 🔹 Calcul réel du total
    def calculate_total(self):
        return sum(item.subtotal() for item in self.items.all())

    # 🔹 Synchronisation automatique
    def update_total(self):
        self.total = self.calculate_total()
        self.save(update_fields=["total"])

    @property
    def total_amount(self):
        return self.total

    def status_label(self):
        return dict(self.PAYMENT_STATUS_CHOICES).get(self.payment_status)

    def method_label(self):
        return dict(self.PAYMENT_METHOD_CHOICES).get(self.payment_method)

    def is_paid(self):
        return self.payment_status == "paid"


class OrderItem(TimeStampedModel):
    """
    Inherits 'id' (UUID) from TimeStampedModel
    """
    order = models.ForeignKey(
        Order,
        related_name="items",
        on_delete=models.CASCADE,
        verbose_name="Commande"
    )

    # Now linking to the UUID-based ProductVariant
    variant = models.ForeignKey(
        ProductVariant,
        on_delete=models.PROTECT,
        verbose_name="Variante du produit"
    )

    product_name = models.CharField(max_length=200, verbose_name="Nom du produit")
    sku = models.CharField(max_length=100, verbose_name="Référence (SKU)")

    price = models.DecimalField(max_digits=10, decimal_places=2, verbose_name="Prix unitaire (FCFA)")
    quantity = models.PositiveIntegerField(verbose_name="Quantité")

    class Meta:
        verbose_name = "Article commandé"
        verbose_name_plural = "Articles commandés"

    def __str__(self):
        return f"{self.product_name} ({self.quantity})"

    def variant_label(self):
        parts = []
        if self.variant.color:
            parts.append(f"Couleur: {self.variant.color}")
        if self.variant.size:
            parts.append(f"Taille: {self.variant.size}")
        return " | ".join(parts) if parts else "—"

    def subtotal(self):
        if self.price and self.quantity:
            return self.price * self.quantity
        return 0