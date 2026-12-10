"""Accès d'un livreur à son espace (/livreur) : un compte de connexion relié
à sa fiche, créé au besoin avec un mot de passe temporaire."""
from django.contrib.auth import get_user_model
from django.db import transaction

from accounts.models import Role
from accounts.passwords import set_temporary_password
from accounts.serializers import RegisterSerializer
from catalog.services.whatsapp import normalize_senegal_phone


class DriverAccessError(Exception):
    pass


def local_phone(raw):
    """Numéro à 9 chiffres, comme les comptes des employés ; None si invalide."""
    full = normalize_senegal_phone(raw)
    return full[3:] if full else None


@transaction.atomic
def grant_access(driver):
    """Relie la fiche à un compte. Renvoie le mot de passe temporaire quand le
    compte vient d'être créé, None quand le numéro avait déjà un compte."""
    phone = local_phone(driver.phone)
    if not phone:
        raise DriverAccessError("Le numéro du livreur n'est pas un numéro sénégalais valide.")
    User = get_user_model()
    user = User.objects.filter(phone=phone).first()
    password = None
    if user is None:
        first_name, _, last_name = (driver.full_name or driver.name).partition(" ")
        user = User(
            username=RegisterSerializer._generate_username(first_name, last_name),
            phone=phone, first_name=first_name, last_name=last_name, role=Role.DRIVER,
        )
        password = set_temporary_password(user)
        if password is None:
            raise DriverAccessError("Impossible de générer un mot de passe temporaire, réessayez.")
        user.save()
    driver.user = user
    driver.save(update_fields=["user", "updated_at"])
    return password


def revoke_access(driver):
    driver.user = None
    driver.save(update_fields=["user", "updated_at"])
