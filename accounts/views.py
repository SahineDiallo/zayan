import requests
from django.conf import settings
from django.contrib.auth import authenticate, login, logout, update_session_auth_hash, get_user_model
from django.contrib.auth.password_validation import validate_password
from django.core.cache import cache
from django.core.exceptions import ValidationError as DjangoValidationError
from django.http import Http404
from django.middleware.csrf import get_token
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes, throttle_classes
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response

from .email_codes import (
    CODE_MESSAGES, CodeError, CodeRateLimited, check_code, issue_code, send_code_email,
    send_existing_account_email,
)
from .models import EmailCodePurpose
from .throttles import CodeThrottle, LoginThrottle, SignupThrottle
from .serializers import ChangePasswordSerializer, EmailSignupSerializer, RegisterSerializer, UserSerializer

User = get_user_model()

GOOGLE_TOKENINFO_URL = "https://oauth2.googleapis.com/tokeninfo"
GOOGLE_ISSUERS = {"accounts.google.com", "https://accounts.google.com"}


def _verify_google_credential(credential):
    """Validate a Google Identity Services ID token and return its claims.

    Uses Google's tokeninfo endpoint so we don't pull in the google-auth
    library for a single call. Returns None on any failure.
    """
    if not credential or not settings.GOOGLE_CLIENT_ID:
        return None
    try:
        resp = requests.get(GOOGLE_TOKENINFO_URL, params={"id_token": credential}, timeout=10)
    except requests.RequestException:
        return None
    if resp.status_code != 200:
        return None
    claims = resp.json()
    if claims.get("aud") != settings.GOOGLE_CLIENT_ID:
        return None
    if claims.get("iss") not in GOOGLE_ISSUERS:
        return None
    if claims.get("email_verified") not in ("true", True):
        return None
    return claims


@api_view(['GET'])
@permission_classes([AllowAny])
def csrf(request):
    """Primes the CSRF cookie for the SPA before it makes its first authenticated POST."""
    return Response({"csrfToken": get_token(request)})


@api_view(['POST'])
@permission_classes([AllowAny])
@throttle_classes([LoginThrottle])
def login_view(request):
    """Connexion par e-mail et mot de passe (spec D2 §2.1), ou ancienne
    connexion par identifiant (téléphone ou nom d'utilisateur) gardée pour les
    comptes anciens et les employés invités avec un mot de passe provisoire."""
    if "email" in request.data:
        return _email_login(request)
    username = request.data.get('username')
    password = request.data.get('password')
    user = authenticate(request, username=username, password=password)
    if user is None:
        return Response({"detail": "Identifiants invalides"}, status=status.HTTP_401_UNAUTHORIZED)
    login(request, user)
    return Response(UserSerializer(user).data)


def _signed_in_response(request, user):
    """Ouvre la session et dit au site où envoyer la personne (Google ou e-mail)."""
    login(request, user, backend="accounts.backends.PhoneOrUsernameBackend")

    # A returning owner of a shop they closed themselves (see
    # VendorViewSet.close) still has their VendorStaff row — needs_onboarding
    # would be False and they'd land back in a dashboard for a dead shop with
    # no explanation. Surface that explicitly instead, with what's needed to
    # restore it, rather than letting them hit a confusing error downstream.
    from vendors.models import Vendor, VendorStatus, VendorStaffRole
    closed_vendor = Vendor.objects.filter(
        staff__user=user, staff__role=VendorStaffRole.OWNER, status=VendorStatus.CLOSED,
    ).distinct().first()
    if closed_vendor is not None:
        return Response({
            **UserSerializer(user).data,
            "needs_onboarding": False,
            "closed_vendor": {
                "id": str(closed_vendor.id),
                "name": closed_vendor.name,
                "slug": closed_vendor.slug,
                "closed_at": closed_vendor.closed_at,
                "has_whatsapp": bool(closed_vendor.whatsapp_number),
            },
        })

    needs_onboarding = not user.vendor_memberships.exists()
    return Response({**UserSerializer(user).data, "needs_onboarding": needs_onboarding})


@api_view(['POST'])
@permission_classes([AllowAny])
def google_auth(request):
    """Sign in / sign up with a Google Identity Services credential.

    No admin validation: the user is created (if new) and logged in straight
    away. `needs_onboarding` tells the SPA whether to send them to the
    shop-creation flow or their existing dashboard.
    """
    claims = _verify_google_credential(request.data.get("credential"))
    if claims is None:
        return Response({"detail": "Connexion Google invalide."}, status=status.HTTP_401_UNAUTHORIZED)

    email = claims["email"].lower()
    user = User.objects.filter(email__iexact=email).first()
    if user is not None and not user.email_verified:
        # Inscription par e-mail jamais confirmée : Google prouve que l'adresse
        # appartient à cette personne, qui reprend le compte. Le mot de passe
        # choisi par l'inconnu qui avait commencé l'inscription ne sert plus.
        user.set_unusable_password()
        user.email_verified = True
        user.save(update_fields=["password", "email_verified"])
        user.email_codes.all().delete()
    if user is None:
        first_name = claims.get("given_name", "")
        last_name = claims.get("family_name", "")
        user = User(
            username=RegisterSerializer._generate_username(first_name, last_name),
            email=email,
            first_name=first_name,
            last_name=last_name,
            phone=None,  # explicit NULL — '' would collide on the unique index
        )
        user.set_unusable_password()
        user.save()

    return _signed_in_response(request, user)


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def logout_view(request):
    logout(request)
    return Response(status=status.HTTP_204_NO_CONTENT)


@api_view(['GET'])
@permission_classes([AllowAny])
def me(request):
    # Sans session, 401 et non le 403 que DRF renvoie avec SessionAuthentication
    # (elle ne propose pas d'en-tête WWW-Authenticate) : la question « qui
    # suis-je ? » appelle « personne n'est connecté », pas « accès refusé ».
    if not request.user.is_authenticated:
        return Response(
            {"detail": "Personne n’est connecté."},
            status=status.HTTP_401_UNAUTHORIZED,
            headers={"WWW-Authenticate": 'Session realm="api"'},
        )
    return Response(UserSerializer(request.user).data)


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def change_password(request):
    serializer = ChangePasswordSerializer(data=request.data, context={"request": request})
    serializer.is_valid(raise_exception=True)
    request.user.set_password(serializer.validated_data["new_password"])
    request.user.save(update_fields=["password"])
    # SessionAuthentication's session hash is derived partly from the password —
    # without this, changing it would silently log the user out mid-flow.
    update_session_auth_hash(request, request.user)
    return Response(status=status.HTTP_204_NO_CONTENT)


# --- Inscription et connexion par e-mail (spec D2 §2) -------------------------

SIGNUP_DETAIL = "Si cette adresse peut être utilisée, un code vient d’y être envoyé."
RESEND_DETAIL = "Si un code peut être envoyé à cette adresse, il arrive dans quelques instants."
SEND_FAILED = "L’e-mail n’a pas pu partir. Réessayez dans un instant."


def _require_email_auth():
    if not settings.EMAIL_AUTH_ENABLED:
        raise Http404


def _send_new_code(user, purpose):
    """Envoie un nouveau code, sauf si les limites d'envoi l'interdisent (sans le dire :
    la réponse ne doit pas révéler si l'adresse est inscrite)."""
    try:
        code = issue_code(user, purpose)
    except CodeRateLimited:
        return
    send_code_email(user, purpose, code)


def _code_error(error):
    return Response({"code": error.code, "detail": CODE_MESSAGES[error.code]}, status=status.HTTP_400_BAD_REQUEST)


@api_view(['GET'])
@permission_classes([AllowAny])
def auth_methods(request):
    return Response({"google": bool(settings.GOOGLE_CLIENT_ID), "email": bool(settings.EMAIL_AUTH_ENABLED)})


@api_view(['POST'])
@permission_classes([AllowAny])
@throttle_classes([SignupThrottle])
def signup(request):
    _require_email_auth()
    serializer = EmailSignupSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    data = serializer.validated_data
    user = User.objects.filter(email__iexact=data["email"]).first()
    try:
        if user is not None and user.email_verified:
            # Une fois par heure au plus, pour qu'on ne puisse pas inonder la boîte de quelqu'un.
            if cache.add(f"compte-existant:{user.pk}", 1, 3600):
                send_existing_account_email(user)
        else:
            if user is None:
                user = User(
                    username=RegisterSerializer._generate_username(data["first_name"], ""),
                    email=data["email"],
                    phone=None,  # NULL explicite : '' entrerait en collision sur l'index unique
                    email_verified=False,
                )
            user.first_name = data["first_name"]
            user.set_password(data["password"])
            user.save()
            _send_new_code(user, EmailCodePurpose.VERIFY)
    except OSError:  # serveur d'envoi injoignable (smtplib lève des OSError)
        return Response({"detail": SEND_FAILED}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
    return Response({"detail": SIGNUP_DETAIL}, status=status.HTTP_202_ACCEPTED)


@api_view(['POST'])
@permission_classes([AllowAny])
@throttle_classes([CodeThrottle])
def verify_email(request):
    _require_email_auth()
    email = str(request.data.get("email", "")).strip().lower()
    user = User.objects.filter(email__iexact=email, email_verified=False).first() if email else None
    if user is None:
        return _code_error(CodeError("invalid_code"))
    try:
        check_code(user, EmailCodePurpose.VERIFY, request.data.get("code", ""))
    except CodeError as error:
        return _code_error(error)
    user.email_verified = True
    user.save(update_fields=["email_verified"])
    return _signed_in_response(request, user)


@api_view(['POST'])
@permission_classes([AllowAny])
@throttle_classes([CodeThrottle])
def resend_code(request):
    _require_email_auth()
    email = str(request.data.get("email", "")).strip().lower()
    purpose = request.data.get("purpose")
    if purpose not in EmailCodePurpose.values or not email:
        return Response({"detail": "Demande incomplète."}, status=status.HTTP_400_BAD_REQUEST)
    users = User.objects.filter(email__iexact=email)
    if purpose == EmailCodePurpose.VERIFY:
        users = users.filter(email_verified=False)
    user = users.first()
    try:
        if user is not None:
            _send_new_code(user, purpose)
    except OSError:
        return Response({"detail": SEND_FAILED}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
    return Response({"detail": RESEND_DETAIL}, status=status.HTTP_202_ACCEPTED)


WRONG_CREDENTIALS = "E-mail ou mot de passe incorrect."
RESET_DETAIL = "Si un compte utilise cette adresse, un code vient d’y être envoyé."


def _email_login(request):
    _require_email_auth()
    email = str(request.data.get("email", "")).strip().lower()
    password = str(request.data.get("password", ""))
    user = User.objects.filter(email__iexact=email, email_verified=True).first() if email else None
    if user is None:
        User().set_password(password)  # même durée de réponse qu'une adresse connue
    elif user.is_active and user.check_password(password):
        return _signed_in_response(request, user)
    return Response({"detail": WRONG_CREDENTIALS}, status=status.HTTP_401_UNAUTHORIZED)


@api_view(['POST'])
@permission_classes([AllowAny])
@throttle_classes([SignupThrottle])
def password_reset(request):
    _require_email_auth()
    email = str(request.data.get("email", "")).strip().lower()
    user = User.objects.filter(email__iexact=email).first() if email else None
    try:
        if user is not None:
            _send_new_code(user, EmailCodePurpose.RESET)
    except OSError:
        return Response({"detail": SEND_FAILED}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
    return Response({"detail": RESET_DETAIL}, status=status.HTTP_202_ACCEPTED)


@api_view(['POST'])
@permission_classes([AllowAny])
@throttle_classes([CodeThrottle])
def password_reset_confirm(request):
    _require_email_auth()
    email = str(request.data.get("email", "")).strip().lower()
    user = User.objects.filter(email__iexact=email).first() if email else None
    password = str(request.data.get("password", ""))
    try:
        # Même contrôle pour une adresse inconnue : le refus du mot de passe ne
        # doit pas dire si l'adresse est inscrite.
        validate_password(password, user=user or User(email=email))
    except DjangoValidationError as error:
        return Response({"password": list(error.messages)}, status=status.HTTP_400_BAD_REQUEST)
    if user is None:
        return _code_error(CodeError("invalid_code"))
    try:
        check_code(user, EmailCodePurpose.RESET, request.data.get("code", ""))
    except CodeError as error:
        return _code_error(error)
    user.set_password(password)
    user.email_verified = True
    user.save(update_fields=["password", "email_verified"])
    user.email_codes.all().delete()
    return _signed_in_response(request, user)
