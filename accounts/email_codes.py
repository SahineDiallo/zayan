"""Codes à 6 chiffres envoyés par e-mail : vérification de l'adresse et mot de
passe oublié (spec D2 §2.2).

Un code est gardé haché. Seul le plus récent d'un usage compte : demander un
nouveau code rend le précédent inutilisable. Les anciens restent en base une
heure, le temps de compter les envois (5 par heure et par adresse au plus).
"""
import secrets
from datetime import timedelta

from django.conf import settings
from django.contrib.auth.hashers import check_password, make_password
from django.core.mail import EmailMultiAlternatives
from django.db import transaction
from django.template.loader import render_to_string
from django.utils import timezone

from .models import EmailCode, EmailCodePurpose, User

CODE_TTL = timedelta(minutes=15)
MAX_ATTEMPTS = 5
RESEND_DELAY = timedelta(seconds=60)
MAX_CODES_PER_HOUR = 5

CODE_MESSAGES = {
    "invalid_code": "Ce code n’est pas le bon. Vérifiez-le ou demandez-en un nouveau.",
    "expired_code": "Ce code a expiré. Demandez-en un nouveau.",
    "too_many_attempts": "Trop d’essais avec ce code. Demandez-en un nouveau.",
}


class CodeRateLimited(Exception):
    """Trop tôt (moins de 60 s après le précédent) ou trop de codes cette heure-ci."""

    def __init__(self, wait_seconds):
        super().__init__(wait_seconds)
        self.wait_seconds = wait_seconds


class CodeError(Exception):
    """Code refusé ; `code` vaut invalid_code, expired_code ou too_many_attempts."""

    def __init__(self, code):
        super().__init__(code)
        self.code = code


def issue_code(user, purpose):
    """Crée un nouveau code pour `user` et le renvoie en clair (à envoyer aussitôt)."""
    now = timezone.now()
    with transaction.atomic():
        User.objects.select_for_update().filter(pk=user.pk).first()  # un envoi à la fois par compte
        codes = EmailCode.objects.filter(user=user, purpose=purpose)
        codes.filter(created_at__lte=now - timedelta(hours=1)).delete()
        sent = list(codes.order_by("-created_at").values_list("created_at", flat=True))
        if sent and now - sent[0] < RESEND_DELAY:
            raise CodeRateLimited(int((sent[0] + RESEND_DELAY - now).total_seconds()) + 1)
        if len(sent) >= MAX_CODES_PER_HOUR:
            raise CodeRateLimited(int((sent[-1] + timedelta(hours=1) - now).total_seconds()) + 1)
        code = f"{secrets.randbelow(10 ** 6):06d}"
        EmailCode.objects.create(
            user=user, purpose=purpose, code_hash=make_password(code),
            expires_at=now + CODE_TTL, created_at=now,
        )
    return code


def check_code(user, purpose, code):
    """Vérifie le dernier code de `user` pour cet usage ; lève CodeError sinon.
    Un code bon est consommé, avec tous ceux du même usage."""
    error = None
    with transaction.atomic():
        latest = (
            EmailCode.objects.select_for_update()
            .filter(user=user, purpose=purpose).order_by("-created_at").first()
        )
        if latest is None:
            error = "invalid_code"
        elif latest.attempts >= MAX_ATTEMPTS:
            error = "too_many_attempts"
        elif timezone.now() >= latest.expires_at:
            error = "expired_code"
        elif not check_password(str(code).strip(), latest.code_hash):
            latest.attempts += 1
            latest.save(update_fields=["attempts"])
            error = "invalid_code"
        else:
            EmailCode.objects.filter(user=user, purpose=purpose).delete()
    if error:
        raise CodeError(error)


def _send(user, subject, template, context):
    context = {"first_name": user.first_name, **context}
    text = render_to_string(f"accounts/email/{template}.txt", context)
    html = render_to_string(f"accounts/email/{template}.html", context)
    message = EmailMultiAlternatives(subject, text, to=[user.email])
    message.attach_alternative(html, "text/html")
    message.send()


def send_code_email(user, purpose, code):
    template = "code_verify" if purpose == EmailCodePurpose.VERIFY else "code_reset"
    minutes = int(CODE_TTL.total_seconds() // 60)
    _send(user, f"{code} est votre code Zayan", template, {"code": code, "minutes": minutes})


def send_existing_account_email(user):
    login_url = f"{settings.FRONTEND_URL.rstrip('/')}/connexion"
    _send(user, "Vous avez déjà un compte Zayan", "existing_account", {"login_url": login_url})
