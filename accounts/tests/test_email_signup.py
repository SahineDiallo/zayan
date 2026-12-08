"""Inscription par e-mail : code de vérification, limites et interrupteur (spec D2 §2)."""
import re
from datetime import timedelta
from unittest import mock

from django.contrib.auth import get_user_model
from django.core import mail
from django.core.cache import cache
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from accounts.models import EmailCode

User = get_user_model()

METHODS = "/api/accounts/methods/"
SIGNUP = "/api/accounts/signup/"
VERIFY = "/api/accounts/verify-email/"
RESEND = "/api/accounts/resend-code/"
PASSWORD = "Baobab-Dakar-2026"
EMAIL = "awa@exemple.sn"


def last_code():
    match = re.fullmatch(r"(\d{6}) est votre code Zayan", mail.outbox[-1].subject)
    assert match, mail.outbox[-1].subject
    return match.group(1)


def later(seconds):
    """Avance l'horloge de Django de `seconds` secondes."""
    return mock.patch("django.utils.timezone.now", return_value=timezone.now() + timedelta(seconds=seconds))


# Hachage rapide : le hachage par défaut, volontairement lent, rendrait ces tests très longs.
FAST_HASH = ["django.contrib.auth.hashers.MD5PasswordHasher"]


@override_settings(
    EMAIL_AUTH_ENABLED=True,
    EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend",
    PASSWORD_HASHERS=FAST_HASH,
)
class EmailSignupTests(TestCase):
    def setUp(self):
        cache.clear()
        self.client = APIClient()

    def signup(self, email=EMAIL, password=PASSWORD, first_name="Awa"):
        return self.client.post(SIGNUP, {"first_name": first_name, "email": email, "password": password}, format="json")

    def verify(self, code, email=EMAIL):
        return self.client.post(VERIFY, {"email": email, "code": code}, format="json")

    def resend(self, email=EMAIL):
        return self.client.post(RESEND, {"email": email, "purpose": "verify"}, format="json")

    @override_settings(GOOGLE_CLIENT_ID="client-google")
    def test_methods(self):
        self.assertEqual(self.client.get(METHODS).json(), {"google": True, "email": True})

    def test_inscription_envoie_un_code(self):
        r = self.signup()
        self.assertEqual(r.status_code, 202, r.content)
        self.assertEqual(len(mail.outbox), 1)
        last_code()
        user = User.objects.get(email=EMAIL)
        self.assertFalse(user.email_verified)
        self.assertTrue(user.has_usable_password())
        self.assertEqual(user.first_name, "Awa")

    def test_adresse_en_majuscules_normalisee(self):
        self.signup(email="Awa@Exemple.SN")
        self.assertTrue(User.objects.filter(email=EMAIL).exists())

    def test_mot_de_passe_trop_court_400(self):
        r = self.signup(password="court")
        self.assertEqual(r.status_code, 400)
        self.assertIn("trop court", str(r.json()))
        self.assertFalse(User.objects.filter(email=EMAIL).exists())

    def test_adresse_verifiee_deja_inscrite(self):
        fresh = self.signup(email="nouvelle@exemple.sn")
        User.objects.create_user(username="awa", email=EMAIL, password="Ancien-mdp-2026", email_verified=True)
        r = self.signup()
        self.assertEqual(r.status_code, fresh.status_code)
        self.assertEqual(r.json(), fresh.json())
        self.assertEqual(mail.outbox[-1].subject, "Vous avez déjà un compte Zayan")
        self.assertEqual(mail.outbox[-1].to, [EMAIL])
        self.assertTrue(User.objects.get(email=EMAIL).check_password("Ancien-mdp-2026"))

    def test_adresse_non_verifiee_reinscrite(self):
        self.signup()
        first = last_code()
        with later(61):
            self.signup(first_name="Aïssatou", password="Autre-mdp-2026")
        user = User.objects.get(email=EMAIL)
        self.assertEqual(user.first_name, "Aïssatou")
        self.assertTrue(user.check_password("Autre-mdp-2026"))
        self.assertEqual(len(mail.outbox), 2)
        if first != last_code():
            self.assertEqual(self.verify(first).json()["code"], "invalid_code")

    def test_code_bon_ouvre_la_session(self):
        self.signup()
        r = self.verify(last_code())
        self.assertEqual(r.status_code, 200, r.content)
        self.assertTrue(r.json()["needs_onboarding"])
        self.assertTrue(User.objects.get(email=EMAIL).email_verified)
        self.assertEqual(self.client.get("/api/accounts/me/").status_code, 200)
        self.assertFalse(EmailCode.objects.exists())

    def test_code_faux(self):
        self.signup()
        wrong = "111111" if last_code() == "000000" else "000000"
        r = self.verify(wrong)
        self.assertEqual(r.status_code, 400)
        self.assertEqual(r.json()["code"], "invalid_code")
        self.assertEqual(self.client.get("/api/accounts/me/").status_code, 401)

    def test_code_expire(self):
        self.signup()
        code = last_code()
        with later(16 * 60):
            r = self.verify(code)
        self.assertEqual(r.json()["code"], "expired_code")

    def test_cinq_essais(self):
        self.signup()
        code = last_code()
        wrong = "111111" if code == "000000" else "000000"
        for _ in range(5):
            self.assertEqual(self.verify(wrong).json()["code"], "invalid_code")
        r = self.verify(code)
        self.assertEqual(r.status_code, 400)
        self.assertEqual(r.json()["code"], "too_many_attempts")

    def test_adresse_inconnue_meme_erreur(self):
        r = self.verify("123456", email="personne@exemple.sn")
        self.assertEqual(r.status_code, 400)
        self.assertEqual(r.json()["code"], "invalid_code")

    def test_code_stocke_hache(self):
        self.signup()
        stored = EmailCode.objects.get()
        self.assertNotIn(last_code(), stored.code_hash)

    def test_nouveau_code_annule_l_ancien(self):
        self.signup()
        first = last_code()
        with later(61):
            self.assertEqual(self.resend().status_code, 202)
            second = last_code()
            if first != second:
                self.assertEqual(self.verify(first).json()["code"], "invalid_code")
            self.assertEqual(self.verify(second).status_code, 200)

    def test_renvoi_trop_tot_ne_renvoie_rien(self):
        self.signup()
        r = self.resend()
        self.assertEqual(r.status_code, 202)
        self.assertEqual(len(mail.outbox), 1)

    def test_cinq_codes_par_heure(self):
        self.signup()
        for minute in range(1, 5):
            with later(61 * minute):
                self.resend()
        self.assertEqual(len(mail.outbox), 5)
        with later(61 * 5):
            r = self.resend()
        self.assertEqual(r.status_code, 202)
        self.assertEqual(len(mail.outbox), 5)

    def test_renvoi_adresse_inconnue_meme_reponse(self):
        self.signup()
        known = self.resend()
        unknown = self.resend(email="personne@exemple.sn")
        self.assertEqual((known.status_code, known.json()), (unknown.status_code, unknown.json()))

    def test_compte_non_verifie_ne_cree_pas_de_boutique(self):
        self.signup()
        user = User.objects.get(email=EMAIL)
        self.client.force_authenticate(user)
        r = self.client.post("/api/vendors/", {"name": "Awa Beauté"}, format="json")
        self.assertEqual(r.status_code, 403)

    @override_settings(EMAIL_AUTH_ENABLED=False)
    def test_interrupteur_coupe_404(self):
        for url, body in ((SIGNUP, {"email": EMAIL}), (VERIFY, {"email": EMAIL}), (RESEND, {"email": EMAIL})):
            self.assertEqual(self.client.post(url, body, format="json").status_code, 404, url)
        self.assertFalse(self.client.get(METHODS).json()["email"])
