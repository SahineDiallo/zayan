from django.contrib.auth.models import AbstractUser
from django.db import models

from .validators import senegal_phone_validator


class Role(models.TextChoices):
    CUSTOMER = "CUSTOMER", "Client"
    VENDOR = "VENDOR", "Vendeur"
    ADMIN = "ADMIN", "Administrateur"
    DRIVER = "DRIVER", "Livreur"


class User(AbstractUser):
    role = models.CharField(max_length=20, choices=Role.choices, default=Role.CUSTOMER)
    # Nullable so Google sign-up users (who never provide a phone) don't all
    # collide on a single blank string. Postgres allows many NULLs under a
    # unique constraint; blank strings would not be unique.
    phone = models.CharField(
        max_length=20,
        unique=True,
        blank=True,
        null=True,
        validators=[senegal_phone_validator],
    )

    # Faux seulement pour un compte créé par l'inscription par e-mail, tant que
    # le code envoyé n'a pas été saisi (spec D2 §2.2). Google, les employés
    # invités et l'administration créent des comptes déjà vérifiés.
    email_verified = models.BooleanField(default=True)

    def __str__(self):
        return self.username


class EmailCodePurpose(models.TextChoices):
    VERIFY = "verify", "Vérification de l'adresse"
    RESET = "reset", "Mot de passe oublié"


class EmailCode(models.Model):
    """Code à 6 chiffres envoyé par e-mail, gardé haché (jamais en clair).
    Seul le plus récent d'un usage compte ; les précédents restent une heure,
    le temps de compter les envois (voir accounts/email_codes.py)."""
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="email_codes")
    purpose = models.CharField(max_length=10, choices=EmailCodePurpose.choices)
    code_hash = models.CharField(max_length=128)
    expires_at = models.DateTimeField()
    attempts = models.PositiveSmallIntegerField(default=0)
    created_at = models.DateTimeField()

    class Meta:
        verbose_name = "Code envoyé par e-mail"
        verbose_name_plural = "Codes envoyés par e-mail"
        indexes = [models.Index(fields=["user", "purpose", "created_at"])]

    def __str__(self):
        return f"{self.user} : {self.get_purpose_display()}"
