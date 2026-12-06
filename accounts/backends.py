from django.contrib.auth import get_user_model
from django.contrib.auth.backends import ModelBackend

User = get_user_model()


class PhoneOrUsernameBackend(ModelBackend):
    """Authenticates by phone (primary), falling back to email, then username.

    Usernames are auto-generated at registration and never shown to the
    user, so phone is the identifier people actually log in with.
    """

    def authenticate(self, request, username=None, password=None, **kwargs):
        if not username:
            return None
        user = (
            User.objects.filter(phone=username).first()
            or User.objects.filter(email__iexact=username).first()
            or User.objects.filter(username=username).first()
        )
        if user and user.check_password(password) and self.user_can_authenticate(user):
            return user
        return None

    def user_can_authenticate(self, user):
        # Un compte inscrit par e-mail n'ouvre aucune session tant que son code
        # n'est pas saisi (spec D2 §2.2) : ni par ce formulaire, ni par une session.
        return super().user_can_authenticate(user) and getattr(user, "email_verified", True)
