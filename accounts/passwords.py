"""Mot de passe temporaire d'un compte créé pour quelqu'un d'autre (employé,
livreur) : la personne le change après sa première connexion."""
import secrets

from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError


def set_temporary_password(user):
    """Choisit un mot de passe qui passe les validateurs, le pose sur `user`
    (sans enregistrer) et le renvoie ; None si aucun essai ne passe."""
    for _ in range(5):
        candidate = secrets.token_urlsafe(9)
        try:
            validate_password(candidate, user=user)
        except ValidationError:
            continue
        user.set_password(candidate)
        return candidate
    return None
