"""catalog.services.llm_provider : choix du fournisseur et appel à Claude.
Aucun appel réseau : le client du SDK anthropic est remplacé par un faux."""
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

from django.test import SimpleTestCase, override_settings

from catalog.services import llm_provider


def _fake_sdk():
    sdk = MagicMock()
    sdk.beta.messages.create.return_value = SimpleNamespace(
        stop_reason="end_turn", content=[SimpleNamespace(type="text", text="Bonjour")],
    )
    return sdk


@override_settings(ANTHROPIC_API_KEY="cle-de-test")
class ClaudeClientTests(SimpleTestCase):
    def test_anthropic_is_accepted_as_provider_name(self):
        for name in ("claude", "anthropic", "Anthropic "):
            with self.subTest(name=name), override_settings(LLM_PROVIDER=name), \
                 patch("anthropic.Anthropic", return_value=_fake_sdk()):
                self.assertIsInstance(llm_provider.get_client(), llm_provider.ClaudeClient)

    def test_unknown_provider_is_refused(self):
        with override_settings(LLM_PROVIDER="openai"):
            with self.assertRaises(llm_provider.ProviderUnavailable):
                llm_provider.get_client()

    def test_run_turn_uses_current_model_with_fallbacks(self):
        sdk = _fake_sdk()
        with patch("anthropic.Anthropic", return_value=sdk):
            client = llm_provider.ClaudeClient()
        client.run_turn(system="s", tools=[], messages=[{"role": "user", "content": "Salut"}])
        kwargs = sdk.beta.messages.create.call_args.kwargs
        self.assertEqual(kwargs["model"], "claude-opus-5-5")
        self.assertEqual(kwargs["fallbacks"], "default")
        self.assertIn("server-side-fallback-2026-07-01", kwargs["betas"])
        self.assertEqual(kwargs["output_config"], {"effort": "medium"})
        self.assertGreaterEqual(kwargs["max_tokens"], 16000)

    def test_run_turn_strips_private_keys_from_tool_results(self):
        """L'API Claude refuse les champs inconnus : « _tool_name » sert
        seulement au convertisseur Gemini et ne doit pas partir chez Claude."""
        sdk = _fake_sdk()
        with patch("anthropic.Anthropic", return_value=sdk):
            client = llm_provider.ClaudeClient()
        tool_result = {"type": "tool_result", "tool_use_id": "t1", "_tool_name": "get_stock_status", "content": "ok"}
        messages = [
            {"role": "user", "content": "Stock ?"},
            {"role": "assistant", "content": [SimpleNamespace(type="tool_use", id="t1")]},
            {"role": "user", "content": [tool_result]},
        ]
        client.run_turn(system="s", tools=[], messages=messages)
        sent = sdk.beta.messages.create.call_args.kwargs["messages"]
        self.assertEqual(sent[2]["content"][0], {"type": "tool_result", "tool_use_id": "t1", "content": "ok"})
        self.assertIn("_tool_name", tool_result)  # l'historique local reste intact
        self.assertIs(sent[1]["content"][0], messages[1]["content"][0])


@override_settings(ANTHROPIC_API_KEY="cle-de-test")
class GenerateTextTests(SimpleTestCase):
    """Texte simple sans outils (description de produit)."""

    def test_claude_returns_text_blocks_joined(self):
        sdk = _fake_sdk()
        sdk.beta.messages.create.return_value = SimpleNamespace(
            stop_reason="end_turn",
            content=[SimpleNamespace(type="thinking", thinking=""),
                     SimpleNamespace(type="text", text="<p>Un</p>"),
                     SimpleNamespace(type="text", text="<p>Deux</p>")],
        )
        with patch("anthropic.Anthropic", return_value=sdk):
            client = llm_provider.ClaudeClient()
        self.assertEqual(client.generate_text(system="s", prompt="p"), "<p>Un</p><p>Deux</p>")
        kwargs = sdk.beta.messages.create.call_args.kwargs
        self.assertEqual(kwargs["messages"], [{"role": "user", "content": "p"}])
        self.assertEqual(kwargs["fallbacks"], "default")
        self.assertNotIn("tools", kwargs)

    @override_settings(GEMINI_API_KEY="cle-de-test")
    def test_gemini_returns_response_text(self):
        genai_client = MagicMock()
        genai_client.models.generate_content.return_value = SimpleNamespace(text="<p>Bonjour</p>")
        with patch("google.genai.Client", return_value=genai_client):
            client = llm_provider.GeminiClient()
        self.assertEqual(client.generate_text(system="s", prompt="p"), "<p>Bonjour</p>")
        kwargs = genai_client.models.generate_content.call_args.kwargs
        self.assertEqual(kwargs["contents"], "p")
        self.assertEqual(kwargs["config"].system_instruction, "s")
