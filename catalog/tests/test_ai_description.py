"""Suggestion de description : elle passe par le fournisseur configuré
(LLM_PROVIDER), comme l'assistant WhatsApp, au lieu d'appeler Anthropic en
dur. Aucun appel réseau : le client est remplacé par un faux."""
from unittest.mock import MagicMock, patch

from rest_framework.test import APITestCase

from catalog.services.llm_provider import ProviderUnavailable
from catalog.tests.factories import make_user, make_vendor, make_vendor_owner

URL = "/api/ai/product-description/"


class AiDescriptionTests(APITestCase):
    def setUp(self):
        self.vendor = make_vendor()
        self.client.force_authenticate(make_vendor_owner(self.vendor))

    def test_uses_configured_provider_and_sanitizes(self):
        fake = MagicMock()
        fake.generate_text.return_value = "```html\n<p>Un savon <script>x</script>doux.</p>\n```"
        with patch("catalog.ai_views.get_client", return_value=fake):
            r = self.client.post(URL, {"name": "Savon", "category": "Soins"}, format="json")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.data["description"], "<p>Un savon doux.</p>")
        kwargs = fake.generate_text.call_args.kwargs
        self.assertIn("Savon", kwargs["prompt"])
        self.assertIn("Soins", kwargs["prompt"])

    def test_unconfigured_provider_returns_503(self):
        with patch("catalog.ai_views.get_client", side_effect=ProviderUnavailable("pas de clé")):
            r = self.client.post(URL, {"name": "Savon"}, format="json")
        self.assertEqual(r.status_code, 503)

    def test_provider_failure_returns_502(self):
        fake = MagicMock()
        fake.generate_text.side_effect = RuntimeError("crédit épuisé")
        with patch("catalog.ai_views.get_client", return_value=fake):
            r = self.client.post(URL, {"name": "Savon"}, format="json")
        self.assertEqual(r.status_code, 502)

    def test_name_is_required(self):
        with patch("catalog.ai_views.get_client") as get_client:
            r = self.client.post(URL, {"name": " "}, format="json")
        self.assertEqual(r.status_code, 400)
        get_client.assert_not_called()

    def test_reserved_to_vendors(self):
        self.client.force_authenticate(make_user())
        r = self.client.post(URL, {"name": "Savon"}, format="json")
        self.assertEqual(r.status_code, 403)


class AiDescriptionPromptTests(APITestCase):
    def test_prompt_forbids_inventing_material_or_dimensions(self):
        """Mode et bijoux : l'IA ne doit pas inventer la matière ni la taille."""
        from catalog.ai_views import _build_prompt

        prompt = _build_prompt(name="Créoles martelées", category="Boucles d’oreilles", notes="")
        self.assertIn("Catégorie : Boucles d’oreilles", prompt)
        self.assertIn("ni matière, ni dimension", prompt)
