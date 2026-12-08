"""Connexion par e-mail, mot de passe oublié, reprise par Google et limites d'essais (spec D2 §2.2)."""
from unittest import mock

from django.contrib.auth import get_user_model
from django.core import mail
from django.core.cache import cache
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from accounts.models import EmailCode, EmailCodePurpose
from accounts.tests.test_email_signup import FAST_HASH, last_code

User = get_user_model()

LOGIN = "/api/accounts/login/"
RESET = "/api/accounts/password-reset/"
CONFIRM = "/api/accounts/password-reset/confirm/"
GOOGLE = "/api/accounts/google/"
ME = "/api/accounts/me/"
EMAIL = "awa@exemple.sn"
PASSWORD = "Baobab-Dakar-2026"
NEW_PASSWORD = "Fromager-Thies-2026"
WRONG = "E-mail ou mot de passe incorrect."


@override_settings(
    EMAIL_AUTH_ENABLED=True,
    EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend",
    PASSWORD_HASHERS=FAST_HASH,
)
class EmailLoginTests(TestCase):
    def setUp(self):
        cache.clear()
        self.client = APIClient()

    def make_user(self, **extra):
        return User.objects.create_user(username="awa", email=EMAIL, password=PASSWORD, first_name="Awa", **extra)

    def login(self, email=EMAIL, password=PASSWORD):
        return self.client.post(LOGIN, {"email": email, "password": password}, format="json")

    def test_connexion_email(self):
        self.make_user()
        r = self.login(email="Awa@Exemple.sn")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertIn("needs_onboarding", r.json())
        self.assertEqual(self.client.get(ME).status_code, 200)

    def test_mauvais_mot_de_passe_et_adresse_inconnue_meme_reponse(self):
        self.make_user()
        bad_password = self.login(password="pas-le-bon")
        unknown = self.login(email="personne@exemple.sn")
        self.assertEqual(bad_password.status_code, 401)
        self.assertEqual(bad_password.json(), {"detail": WRONG})
        self.assertEqual((unknown.status_code, unknown.json()), (401, {"detail": WRONG}))

    def test_compte_non_verifie_refuse(self):
        self.make_user(email_verified=False)
        r = self.login()
        self.assertEqual((r.status_code, r.json()), (401, {"detail": WRONG}))
        self.assertEqual(self.client.get(ME).status_code, 401)

    def test_ancienne_connexion_username(self):
        User.objects.create_user(username="caissier", password=PASSWORD)
        r = self.client.post(LOGIN, {"username": "caissier", "password": PASSWORD}, format="json")
        self.assertEqual(r.status_code, 200, r.content)

    def test_mot_de_passe_oublie_meme_reponse(self):
        self.make_user()
        known = self.client.post(RESET, {"email": EMAIL}, format="json")
        unknown = self.client.post(RESET, {"email": "personne@exemple.sn"}, format="json")
        self.assertEqual(known.status_code, 202)
        self.assertEqual((known.status_code, known.json()), (unknown.status_code, unknown.json()))
        self.assertEqual(len(mail.outbox), 1)
        self.assertEqual(mail.outbox[0].to, [EMAIL])
        last_code()

    def confirm(self, code, password=NEW_PASSWORD):
        return self.client.post(CONFIRM, {"email": EMAIL, "code": code, "password": password}, format="json")

    def test_reset_confirm(self):
        user = self.make_user(email_verified=False)
        self.client.post(RESET, {"email": EMAIL}, format="json")
        r = self.confirm(last_code())
        self.assertEqual(r.status_code, 200, r.content)
        user.refresh_from_db()
        self.assertTrue(user.check_password(NEW_PASSWORD))
        self.assertTrue(user.email_verified)
        self.assertFalse(EmailCode.objects.filter(user=user).exists())
        self.assertEqual(self.client.get(ME).status_code, 200)

    def test_reset_code_faux(self):
        self.make_user()
        self.client.post(RESET, {"email": EMAIL}, format="json")
        wrong = "111111" if last_code() == "000000" else "000000"
        r = self.confirm(wrong)
        self.assertEqual((r.status_code, r.json()["code"]), (400, "invalid_code"))
        self.assertTrue(User.objects.get(email=EMAIL).check_password(PASSWORD))

    def test_reset_mot_de_passe_trop_faible_400(self):
        self.make_user()
        self.client.post(RESET, {"email": EMAIL}, format="json")
        code = last_code()
        r = self.confirm(code, password="court")
        self.assertEqual(r.status_code, 400)
        self.assertIn("password", r.json())
        self.assertEqual(self.confirm(code).status_code, 200)

    def test_reset_mot_de_passe_faible_meme_reponse_adresse_inconnue(self):
        # Revue finale : le refus du mot de passe ne doit pas dire si l'adresse est inscrite.
        self.make_user()
        body = {"code": "000000", "password": "court"}
        known = self.client.post(CONFIRM, {"email": EMAIL, **body}, format="json")
        unknown = self.client.post(CONFIRM, {"email": "personne@exemple.sn", **body}, format="json")
        self.assertEqual(known.status_code, 400)
        self.assertEqual((unknown.status_code, unknown.json()), (known.status_code, known.json()))

    def test_reset_compte_google(self):
        user = User.objects.create_user(username="awa", email=EMAIL)
        user.set_unusable_password()
        user.save()
        self.client.post(RESET, {"email": EMAIL}, format="json")
        self.assertEqual(self.confirm(last_code()).status_code, 200)
        user.refresh_from_db()
        self.assertTrue(user.check_password(NEW_PASSWORD))

    @mock.patch("accounts.views._verify_google_credential")
    def test_reprise_par_google(self, verify):
        user = self.make_user(email_verified=False)
        EmailCode.objects.create(
            user=user, purpose=EmailCodePurpose.VERIFY, code_hash="x",
            expires_at="2099-01-01T00:00:00Z", created_at="2026-01-01T00:00:00Z",
        )
        verify.return_value = {"email": EMAIL, "given_name": "Awa", "family_name": "Diop"}
        r = self.client.post(GOOGLE, {"credential": "jeton"}, format="json")
        self.assertEqual(r.status_code, 200, r.content)
        user.refresh_from_db()
        self.assertTrue(user.email_verified)
        self.assertFalse(user.has_usable_password())
        self.assertFalse(EmailCode.objects.filter(user=user).exists())
        self.client.post("/api/accounts/logout/")
        self.assertEqual(self.login().status_code, 401)

    def test_ancienne_connexion_compte_non_verifie_refusee(self):
        # Revue finale : l'ancien formulaire (identifiant = e-mail) n'ouvre pas un compte non vérifié.
        self.make_user(email_verified=False)
        r = self.client.post(LOGIN, {"username": EMAIL, "password": PASSWORD}, format="json")
        self.assertEqual(r.status_code, 401)
        self.assertEqual(self.client.get(ME).status_code, 401)

    def test_limite_connexion_malgre_x_forwarded_for_change(self):
        # Derrière nginx, X-Forwarded-For vaut « ce que le client a envoyé, sa vraie adresse ».
        for i in range(20):
            self.client.post(LOGIN, {"email": "personne@exemple.sn", "password": "x"}, format="json",
                             HTTP_X_FORWARDED_FOR=f"10.0.0.{i}, 203.0.113.5")
        r = self.client.post(LOGIN, {"email": "personne@exemple.sn", "password": "x"}, format="json",
                             HTTP_X_FORWARDED_FOR="10.0.0.99, 203.0.113.5")
        self.assertEqual(r.status_code, 429)

    def test_limite_connexion(self):
        for _ in range(20):
            self.assertEqual(self.login(email="personne@exemple.sn").status_code, 401)
        self.assertEqual(self.login(email="personne@exemple.sn").status_code, 429)

    @override_settings(EMAIL_AUTH_ENABLED=False)
    def test_interrupteur_coupe_404(self):
        self.make_user()
        self.assertEqual(self.login().status_code, 404)
        self.assertEqual(self.client.post(RESET, {"email": EMAIL}, format="json").status_code, 404)
        self.assertEqual(self.client.post(CONFIRM, {"email": EMAIL}, format="json").status_code, 404)
