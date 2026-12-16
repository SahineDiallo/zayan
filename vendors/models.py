import uuid

from django.conf import settings
from django.db import models

from accounts.validators import senegal_phone_validator
from catalog.models import TimeStampedModel

from .plans import SubscriptionStatus, VendorPlan
from .subdomains import unique_shop_slug


class VendorStatus(models.TextChoices):
    PENDING = "PENDING", "En attente"
    APPROVED = "APPROVED", "Approuvée"
    REJECTED = "REJECTED", "Rejetée"
    SUSPENDED = "SUSPENDED", "Suspendue"
    # Vendor-initiated closure (the "danger zone" delete-my-account action).
    # Soft only — never destroys products/orders/invoices — hides the shop
    # everywhere and blocks re-activation via the normal is_active toggle.
    # Distinct from SUSPENDED, which is an admin action against the vendor's
    # wishes.
    CLOSED = "CLOSED", "Fermée par le marchand"


class StorefrontTemplate(models.TextChoices):
    MINIMAL = "MINIMAL", "Minimal"
    SPLIT = "SPLIT", "Duo"
    EDITORIAL = "EDITORIAL", "Éditorial"
    COSMIKA = "COSMIKA", "Cosmika"
    PANORAMA = "PANORAMA", "Panorama"
    VITRINE = "VITRINE", "Vitrine"


class Vendor(TimeStampedModel):
    name = models.CharField(
        max_length=150,
        unique=True,
        error_messages={"unique": "Ce nom de boutique est déjà utilisé, veuillez en choisir un autre."},
    )
    slug = models.SlugField(unique=True, blank=True)
    # Ce que vend la boutique, choisi à l'inscription (clés de vendors/onboarding.SELLS_KEYS).
    sells = models.JSONField(default=list, blank=True)
    # Familles (catégories racines) proposées quand la boutique ajoute un
    # produit ; aucune : toutes. Précochées à l'inscription d'après `sells`.
    product_families = models.ManyToManyField(
        "catalog.Category", blank=True, related_name="+", verbose_name="Familles de produits",
    )
    logo = models.ImageField(upload_to="vendors/logos/", blank=True, null=True)
    banner = models.ImageField(upload_to="vendors/banners/", blank=True, null=True)
    description = models.TextField(blank=True)

    # Public storefront (/boutiques/{slug}) customization — fixed slots only,
    # no per-section reordering; see StorefrontTemplate for the 3 layouts.
    storefront_template = models.CharField(
        max_length=20, choices=StorefrontTemplate.choices, default=StorefrontTemplate.MINIMAL
    )
    storefront_headline = models.CharField(max_length=120, blank=True)
    storefront_subheadline = models.CharField(max_length=200, blank=True)
    featured_products = models.ManyToManyField(
        "catalog.Product", blank=True, related_name="featured_in_vendors"
    )

    phone = models.CharField(max_length=20, blank=True, validators=[senegal_phone_validator])
    email = models.EmailField(blank=True)
    wave_number = models.CharField(
        max_length=20,
        blank=True,
        validators=[senegal_phone_validator],
        help_text="Numéro Wave où les acheteurs envoient le paiement",
    )
    whatsapp_number = models.CharField(
        max_length=20,
        blank=True,
        validators=[senegal_phone_validator],
        help_text="Reçoit les notifications de nouvelle commande",
    )
    # WhatsApp envoie parfois un identifiant masqué (LID) au lieu du numéro de
    # l'expéditeur. Le propriétaire le relie à sa boutique en envoyant un code
    # (voir vendors/services/whatsapp_link.py) ; l'assistant le reconnaît alors.
    whatsapp_lid = models.CharField(
        max_length=64, blank=True, db_index=True,
        help_text="Identifiant WhatsApp masqué relié à l'assistant",
    )

    # Legal/tax identity — optional, filled in by the vendor in Paramètres.
    # Shown on generated invoices/proformas when present; the document is
    # still generated without them, just without the NINEA/RCCM lines.
    ninea = models.CharField(max_length=20, blank=True, help_text="Numéro d'Identification National des Entreprises et Associations")
    rccm = models.CharField(max_length=30, blank=True, help_text="Numéro Registre du Commerce et du Crédit Mobilier")
    legal_address = models.CharField(max_length=255, blank=True, help_text="Adresse légale affichée sur les factures")
    # Pre-fills the TVA field on every new invoice/proforma — still editable
    # per document, this just saves re-typing the vendor's usual rate.
    default_tva_rate = models.DecimalField(max_digits=5, decimal_places=2, default=18)

    status = models.CharField(max_length=20, choices=VendorStatus.choices, default=VendorStatus.PENDING)
    approved_at = models.DateTimeField(null=True, blank=True)
    approved_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="approved_vendors",
    )
    rejection_reason = models.TextField(blank=True)
    closed_at = models.DateTimeField(null=True, blank=True)

    # Subscription package — see vendors/plans.py for what each one unlocks.
    plan = models.CharField(max_length=20, choices=VendorPlan.choices, default=VendorPlan.LINGUERE)
    subscription_status = models.CharField(
        max_length=20, choices=SubscriptionStatus.choices, default=SubscriptionStatus.TRIALING
    )
    trial_ends_at = models.DateTimeField(null=True, blank=True)
    plan_billing_period = models.CharField(
        max_length=10,
        choices=[("MONTH", "Mensuel"), ("YEAR", "Annuel")],
        default="MONTH",
    )
    plan_selected_at = models.DateTimeField(null=True, blank=True)
    # An upgrade requested mid-cycle: takes effect on the next successful
    # renewal (apply_subscription_result), not immediately — no proration.
    # Only ever a *higher* recurring tier than the current plan; downgrades
    # and any move to/from Diankh Bi (a different billing model entirely)
    # aren't offered through this field yet. None means no upgrade pending.
    pending_plan = models.CharField(max_length=20, choices=VendorPlan.choices, null=True, blank=True)
    # Paid access runs until here. While TRIALING it mirrors trial_ends_at.
    # Not used by Diankh Bi (one-time inscription — see inscription_paid_at).
    paid_until = models.DateTimeField(null=True, blank=True)
    last_reminded_at = models.DateTimeField(null=True, blank=True)  # dunning
    # check_low_stock is invoked as a fresh process per cron run, so an
    # in-memory cache can't dedupe across runs the way ops_alerts.py's
    # request-scoped dedup does — this needs to survive the process exiting.
    last_low_stock_alert_at = models.DateTimeField(null=True, blank=True)

    # Diankh Bi: the 9 900 F inscription is paid once and the account never
    # expires. Set on first successful payment; None means "not activated yet".
    inscription_paid_at = models.DateTimeField(null=True, blank=True)

    # % Zayan keeps on each sale. 0 on the subscription plans, 6 on Diankh Bi.
    commission_rate = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True, default=0)

    default_delivery_fee = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    is_active = models.BooleanField(default=True, help_text="Interrupteur du vendeur lui-même (indépendant de l'approbation admin)")

    class Meta:
        verbose_name = "Vendeur"
        verbose_name_plural = "Vendeurs"
        ordering = ["name"]

    def save(self, *args, **kwargs):
        if not self.slug:
            # Le slug sert aussi de sous-domaine ({slug}.zayan-sn.com) : il est
            # rendu valide en DNS et unique (voir vendors/subdomains.py).
            self.slug = unique_shop_slug(self.name, exclude_pk=self.pk)
        super().save(*args, **kwargs)

    # --- Plan helpers -------------------------------------------------------

    @property
    def plan_config(self):
        from .plans import plan_config
        return plan_config(self.plan)

    def plan_limit(self, key):
        """A numeric limit for the current plan, or None for unlimited."""
        from .plans import plan_limit
        return plan_limit(self.plan, key)

    def plan_has_feature(self, key):
        from .plans import plan_has_feature
        return plan_has_feature(self.plan, key)

    @property
    def trial_days_left(self):
        import math

        from django.utils import timezone

        if not self.trial_ends_at:
            return 0
        remaining = (self.trial_ends_at - timezone.now()).total_seconds()
        return max(0, math.ceil(remaining / 86400))

    @property
    def access_until(self):
        """The later of trial end and paid-through — when the shop goes dark
        if nothing is paid."""
        dates = [d for d in (self.trial_ends_at, self.paid_until) if d]
        return max(dates) if dates else None

    def __str__(self):
        return self.name


class SubscriptionPaymentStatus(models.TextChoices):
    PENDING = "PENDING", "En attente"
    COMPLETED = "COMPLETED", "Payé"
    FAILED = "FAILED", "Échoué"
    CANCELLED = "CANCELLED", "Annulé"


class SubscriptionPaymentKind(models.TextChoices):
    PERIOD = "PERIOD", "Période"
    UPGRADE = "UPGRADE", "Montée en cours de période"


class SubscriptionPayment(TimeStampedModel):
    """One vendor subscription charge, collected via a Wave checkout to Zayan's
    wallet (client_reference = "sub-<id>"). On success it extends
    Vendor.paid_until by one billing period."""
    vendor = models.ForeignKey(Vendor, on_delete=models.CASCADE, related_name="subscription_payments")
    plan = models.CharField(max_length=20, choices=VendorPlan.choices)
    billing_period = models.CharField(
        max_length=10,
        choices=[("MONTH", "Mensuel"), ("YEAR", "Annuel"), ("ONCE", "Unique")],
    )
    amount = models.PositiveIntegerField(help_text="FCFA, whole")

    status = models.CharField(
        max_length=12, choices=SubscriptionPaymentStatus.choices,
        default=SubscriptionPaymentStatus.PENDING,
    )
    wave_checkout_session_id = models.CharField(max_length=32, blank=True)  # cos-...
    wave_launch_url = models.URLField(blank=True)
    wave_transaction_id = models.CharField(max_length=32, blank=True)
    wave_checkout_expires_at = models.DateTimeField(null=True, blank=True)

    period_start = models.DateTimeField(null=True, blank=True)
    period_end = models.DateTimeField(null=True, blank=True)
    paid_at = models.DateTimeField(null=True, blank=True)
    is_renewal = models.BooleanField(default=False)
    # PERIOD achète une période entière ; UPGRADE paie la différence au
    # prorata jusqu'à paid_until, qui ne bouge pas.
    kind = models.CharField(max_length=10, choices=SubscriptionPaymentKind.choices,
                            default=SubscriptionPaymentKind.PERIOD)

    # Sweep of this revenue out of the shared wallet to Zayan's number.
    payout_status = models.CharField(
        max_length=12, choices=SubscriptionPaymentStatus.choices,
        default=SubscriptionPaymentStatus.PENDING,
    )
    payout_idempotency_key = models.UUIDField(default=uuid.uuid4, editable=False)
    payout_wave_id = models.CharField(max_length=32, blank=True)   # pt-...
    payout_msisdn = models.CharField(max_length=20, blank=True)
    payout_error = models.CharField(max_length=200, blank=True)
    payout_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        verbose_name = "Paiement d'abonnement"
        verbose_name_plural = "Paiements d'abonnement"
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.vendor.name} · {self.plan} · {self.amount} ({self.status})"


class VendorBanner(TimeStampedModel):
    """Rotating hero images for a vendor's storefront — supplementary to the
    single Vendor.banner field, which stays untouched as a fallback for
    vendors who haven't uploaded any of these yet."""
    vendor = models.ForeignKey(Vendor, on_delete=models.CASCADE, related_name="banners")
    image = models.ImageField(upload_to="vendors/storefront_banners/")
    position = models.PositiveIntegerField(default=0)

    class Meta:
        verbose_name = "Bannière de boutique"
        verbose_name_plural = "Bannières de boutique"
        ordering = ["position", "created_at"]

    def __str__(self):
        return f"{self.vendor.name} — bannière {self.position}"


class VendorTestimonial(TimeStampedModel):
    """A vendor-authored testimonial quote for the Cosmika storefront theme —
    not a real customer review system, just decorative copy the vendor
    types themselves (name, quote, star rating)."""
    vendor = models.ForeignKey(Vendor, on_delete=models.CASCADE, related_name="testimonials")
    author_name = models.CharField(max_length=80)
    quote = models.TextField(max_length=280)
    rating = models.PositiveSmallIntegerField(default=5)
    position = models.PositiveIntegerField(default=0)

    class Meta:
        verbose_name = "Témoignage"
        verbose_name_plural = "Témoignages"
        ordering = ["position", "created_at"]

    def __str__(self):
        return f"{self.vendor.name} — {self.author_name}"


class VendorStaffRole(models.TextChoices):
    OWNER = "OWNER", "Propriétaire"
    STAFF = "STAFF", "Employé"


class VendorStaff(TimeStampedModel):
    vendor = models.ForeignKey(Vendor, on_delete=models.CASCADE, related_name="staff")
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="vendor_memberships")
    role = models.CharField(max_length=10, choices=VendorStaffRole.choices, default=VendorStaffRole.OWNER)
    invited_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+"
    )

    # Ignored for OWNER rows (owner access always bypasses these — see
    # vendors/access.py) but still set True on owner creation for display
    # consistency. Default False so a freshly invited member starts with
    # nothing until the owner grants access — least-privilege for new hires.
    can_manage_products = models.BooleanField(default=False, verbose_name="Produits & Inventaire")
    can_manage_orders = models.BooleanField(default=False, verbose_name="Commandes")
    can_manage_settings = models.BooleanField(default=False, verbose_name="Paramètres")
    can_manage_storefront = models.BooleanField(default=False, verbose_name="Ma boutique")
    can_use_pos = models.BooleanField(default=False, verbose_name="Caisse")
    can_manage_expenses = models.BooleanField(default=False, verbose_name="Dépenses")

    # Optional — most staff (especially the owner) have none. When set, the
    # Dépenses > Salaires tab expects one salary Expense per month for this
    # person and flags them as "à payer" until one exists for the current
    # month. Nothing pays automatically; the vendor still confirms each one.
    monthly_salary = models.DecimalField(
        max_digits=10, decimal_places=2, null=True, blank=True,
        verbose_name="Salaire mensuel",
    )
    # Vide = actif. Rempli quand l'offre ne compte plus assez de places : la
    # ligne reste (rien n'est supprimé) mais ne donne plus aucun accès.
    suspended_at = models.DateTimeField(null=True, blank=True, verbose_name="Suspendu le")
    # Cloche de l'espace : tout ce qui est plus ancien est « vu » pour ce membre.
    notifications_seen_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        verbose_name = "Membre du vendeur"
        verbose_name_plural = "Membres du vendeur"
        unique_together = ("vendor", "user")

    def __str__(self):
        return f"{self.user} @ {self.vendor} ({self.role})"


class VendorDeliveryZone(TimeStampedModel):
    vendor = models.ForeignKey(Vendor, on_delete=models.CASCADE, related_name="delivery_zones")
    zone_name = models.CharField(max_length=100)
    fee = models.DecimalField(max_digits=10, decimal_places=2)

    class Meta:
        verbose_name = "Zone de livraison"
        verbose_name_plural = "Zones de livraison"
        unique_together = ("vendor", "zone_name")
        ordering = ["zone_name"]

    def __str__(self):
        return f"{self.vendor.name} - {self.zone_name} ({self.fee} FCFA)"


class VendorReactivationCode(TimeStampedModel):
    """A one-time WhatsApp code sent to confirm a returning owner's identity
    before re-opening a shop they previously closed themselves (see
    VendorViewSet.close). Short-lived and single-use — a fresh code
    invalidates any earlier one for the same vendor (see request_reactivation),
    so there's never more than one row per vendor worth checking."""
    vendor = models.OneToOneField(Vendor, on_delete=models.CASCADE, related_name="reactivation_code")
    code = models.CharField(max_length=6)
    expires_at = models.DateTimeField()
    attempts = models.PositiveSmallIntegerField(default=0)

    class Meta:
        verbose_name = "Code de réactivation"
        verbose_name_plural = "Codes de réactivation"

    def __str__(self):
        return f"{self.vendor.name} — code de réactivation"


class WhatsAppLinkCode(TimeStampedModel):
    """Code à 6 chiffres que le propriétaire envoie depuis son WhatsApp
    (« ZAYAN 482913 ») pour relier cet expéditeur à l'assistant de sa
    boutique. Un seul code actif par boutique, valable 15 minutes, à usage
    unique."""
    vendor = models.OneToOneField(Vendor, on_delete=models.CASCADE, related_name="whatsapp_link_code")
    code = models.CharField(max_length=6, db_index=True)
    expires_at = models.DateTimeField()

    class Meta:
        verbose_name = "Code de liaison WhatsApp"
        verbose_name_plural = "Codes de liaison WhatsApp"

    def __str__(self):
        return f"{self.vendor.name} — code de liaison WhatsApp"


class AssistantUsage(TimeStampedModel):
    """Messages traités par l'assistant WhatsApp pour une boutique, par mois
    civil (fuseau de Django). Le quota de l'offre se lit dessus."""
    vendor = models.ForeignKey(Vendor, on_delete=models.CASCADE, related_name="assistant_usage")
    month = models.DateField(help_text="1er jour du mois")
    messages = models.PositiveIntegerField(default=0)
    warned_at = models.DateTimeField(null=True, blank=True)
    capped_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        verbose_name = "Usage de l'assistant"
        verbose_name_plural = "Usage de l'assistant"
        unique_together = ("vendor", "month")

    def __str__(self):
        return f"{self.vendor} {self.month:%m/%Y} : {self.messages}"


class VendorOnboarding(TimeStampedModel):
    """Premiers pas d'une boutique créée par l'assistant (spec D2 §4). Les
    étapes logo, produit, livraison et site se lisent sur les vraies données ;
    seuls le partage, l'état replié et la fin sont gardés ici. Une boutique
    sans cette ligne (créée avant D2) ne voit jamais la carte."""
    vendor = models.OneToOneField(Vendor, on_delete=models.CASCADE, related_name="onboarding")
    shared_at = models.DateTimeField(null=True, blank=True)
    completed_at = models.DateTimeField(null=True, blank=True)
    collapsed = models.BooleanField(default=False)

    class Meta:
        verbose_name = "Premiers pas"
        verbose_name_plural = "Premiers pas"

    def __str__(self):
        return f"Premiers pas de {self.vendor.name}"


class VendorNotificationKind(models.TextChoices):
    ORDER_NEW = "ORDER_NEW", "Nouvelle commande"
    ORDER_CANCELLED = "ORDER_CANCELLED", "Commande annulée"
    CLAIM_OPENED = "CLAIM_OPENED", "Réclamation"
    LOW_STOCK = "LOW_STOCK", "Stock bas"


class VendorNotification(models.Model):
    """Un événement de la boutique, montré dans la cloche et envoyé en push (vendors/notifications.py)."""

    vendor = models.ForeignKey(Vendor, on_delete=models.CASCADE, related_name="notifications")
    kind = models.CharField(max_length=20, choices=VendorNotificationKind.choices)
    title = models.CharField(max_length=120)
    body = models.CharField(max_length=255, blank=True)
    url = models.CharField(max_length=200)
    # Un même événement (webhook Wave rejoué…) ne notifie qu'une fois.
    dedup_key = models.CharField(max_length=100, null=True, blank=True, unique=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at", "-id"]
        indexes = [models.Index(fields=["vendor", "-created_at"])]
        verbose_name = "Notification de boutique"
        verbose_name_plural = "Notifications de boutique"

    def __str__(self):
        return f"{self.vendor.name} : {self.title}"


class PushSubscription(models.Model):
    """Un appareil (navigateur) qui reçoit les notifications push d'un compte."""

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="push_subscriptions")
    endpoint = models.URLField(max_length=500, unique=True)
    p256dh = models.CharField(max_length=100)
    auth = models.CharField(max_length=50)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = "Abonnement push"
        verbose_name_plural = "Abonnements push"

    def __str__(self):
        return f"Appareil de {self.user}"
