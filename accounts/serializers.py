import random

from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.utils.text import slugify
from rest_framework import serializers

User = get_user_model()


class UserSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ["id", "username", "email", "first_name", "last_name", "phone", "role", "is_staff"]
        read_only_fields = ["id", "role", "is_staff"]


class RegisterSerializer(serializers.ModelSerializer):
    # Email isn't collected at account creation — many customers in this market don't
    # use it. It's asked for later, optionally, as part of the vendor shop application.
    password = serializers.CharField(write_only=True, validators=[validate_password])
    phone = serializers.CharField(required=True)

    class Meta:
        model = User
        fields = ["password", "first_name", "last_name", "phone", "role"]

    def validate_phone(self, value):
        if User.objects.filter(phone=value).exists():
            raise serializers.ValidationError("Un compte existe déjà avec ce numéro de téléphone.")
        return value

    def validate_role(self, value):
        # Registration only creates CUSTOMER or VENDOR accounts; ADMIN is granted manually.
        if value == "ADMIN":
            raise serializers.ValidationError("Rôle invalide.")
        return value

    def create(self, validated_data):
        password = validated_data.pop("password")
        validated_data["username"] = self._generate_username(
            validated_data.get("first_name", ""), validated_data.get("last_name", "")
        )
        user = User(**validated_data)
        user.set_password(password)
        user.save()
        return user

    @staticmethod
    def _generate_username(first_name, last_name):
        # Users log in with their phone number, so the username is an internal
        # identifier only (Django's auth system requires one) — never shown or asked for.
        base = slugify(f"{first_name} {last_name}").replace("-", "") or "user"
        base = base[:20]
        while True:
            candidate = f"{base}{random.randint(1000, 9999)}"
            if not User.objects.filter(username=candidate).exists():
                return candidate


class ChangePasswordSerializer(serializers.Serializer):
    current_password = serializers.CharField(write_only=True)
    new_password = serializers.CharField(write_only=True, validators=[validate_password])

    def validate_current_password(self, value):
        if not self.context["request"].user.check_password(value):
            raise serializers.ValidationError("Mot de passe actuel incorrect.")
        return value


class EmailSignupSerializer(serializers.Serializer):
    """Inscription par e-mail (spec D2 §2.1) : prénom, adresse, mot de passe."""
    first_name = serializers.CharField(max_length=150)
    email = serializers.EmailField(max_length=254)
    password = serializers.CharField(max_length=128, write_only=True, trim_whitespace=False)

    def validate_email(self, value):
        return value.strip().lower()

    def validate(self, attrs):
        from django.contrib.auth.password_validation import validate_password
        from django.core.exceptions import ValidationError as DjangoValidationError

        probe = User(email=attrs["email"], first_name=attrs["first_name"])
        try:
            validate_password(attrs["password"], user=probe)
        except DjangoValidationError as error:
            raise serializers.ValidationError({"password": list(error.messages)})
        return attrs
