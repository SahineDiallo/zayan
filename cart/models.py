import uuid
from django.db import models
from catalog.models import ProductVariant, TimeStampedModel

class Cart(TimeStampedModel):
    """
    Cart is identified by a UUID 'session_key'.
    Next.js will store this string (e.g., '550e8400...') in localStorage 
    and send it in headers to identify the user.
    """
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    session_key = models.UUIDField(unique=True, default=uuid.uuid4, editable=False)
    # Optional: Link to User if you add auth later
    # user = models.OneToOneField(User, on_delete=models.CASCADE, null=True, blank=True)

    class Meta:
        verbose_name = "Panier"
        verbose_name_plural = "Paniers"

    def __str__(self):
        return f"Cart {self.session_key}"

    @property
    def total_price(self):
        return sum(item.subtotal() for item in self.items.all())

    @property
    def total_items(self):
        return sum(item.quantity for item in self.items.all())

class CartItem(TimeStampedModel):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    cart = models.ForeignKey(Cart, related_name="items", on_delete=models.CASCADE)
    variant = models.ForeignKey(ProductVariant, on_delete=models.CASCADE)
    quantity = models.PositiveIntegerField(default=1)

    class Meta:
        verbose_name = "Article dans le panier"
        verbose_name_plural = "Articles dans le panier"
        # Prevent duplicate variants in the same cart
        unique_together = ['cart', 'variant']

    def __str__(self):
        return f"{self.quantity} x {self.variant.sku}"

    @property
    def subtotal(self):
        # Logic: Use promo_price if available
        price = self.variant.promo_price if self.variant.promo_price else self.variant.price
        return price * self.quantity