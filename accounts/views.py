import requests
from django.conf import settings
from django.contrib.auth import authenticate, login, logout, update_session_auth_hash, get_user_model
from django.middleware.csrf import get_token
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response

from .serializers import ChangePasswordSerializer, RegisterSerializer, UserSerializer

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
def login_view(request):
    """Legacy phone + password login. No UI points here anymore (sign-up is
    Google-only), but the endpoint stays for pre-existing accounts and for
    invited staff who received a temporary password."""
    username = request.data.get('username')
    password = request.data.get('password')
    user = authenticate(request, username=username, password=password)
    if user is None:
        return Response({"detail": "Identifiants invalides"}, status=status.HTTP_401_UNAUTHORIZED)
    login(request, user)
    return Response(UserSerializer(user).data)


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
@permission_classes([IsAuthenticated])
def logout_view(request):
    logout(request)
    return Response(status=status.HTTP_204_NO_CONTENT)


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def me(request):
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
