from django.core.validators import RegexValidator

senegal_phone_validator = RegexValidator(
    regex=r'^(77|78|76|70|75|33|71)[0-9]{7}$',
    message="Numéro de téléphone invalide (format Sénégal attendu)",
)
