from django.contrib.auth.models import AbstractUser
from django.db import models

from .validators import senegal_phone_validator


class Role(models.TextChoices):
    CUSTOMER = "CUSTOMER", "Client"
    VENDOR = "VENDOR", "Vendeur"
    ADMIN = "ADMIN", "Administrateur"


class User(AbstractUser):
    role = models.CharField(max_length=20, choices=Role.choices, default=Role.CUSTOMER)
    phone = models.CharField(
        max_length=20,
        unique=True,
        blank=True,
        validators=[senegal_phone_validator],
    )

    def __str__(self):
        return self.username
