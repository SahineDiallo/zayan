"""Thin provider abstraction so catalog.services.assistant's tool-use loop
doesn't care whether the model behind it is Claude or Gemini.

Why this exists: the WhatsApp assistant launched on Gemini's free tier
(no Anthropic credit yet — see the phase-1 rollout discussion) but every
tool definition, the slot-filling prompt, and the confirm-before-write
guardrail are provider-agnostic. Swapping back to Claude once there's
paying-client budget should be a one-line settings change, not a rewrite —
that's the whole point of this module.

Both clients normalize to the same shape Anthropic's SDK already uses
(content blocks with .type/.name/.id/.input for tool_use, .text for text),
since assistant.py was written against that shape first.
"""

import logging
from dataclasses import dataclass, field

from django.conf import settings

logger = logging.getLogger(__name__)


@dataclass
class ToolUseBlock:
    type: str = "tool_use"
    id: str = ""
    name: str = ""
    input: dict = field(default_factory=dict)
    # Gemini 3.x-only: opaque signature Gemini requires echoed back on the
    # same function_call part when it's replayed in history, or the next
    # call 400s ("missing thought_signature"). Unused by Claude.
    thought_signature: bytes = None


@dataclass
class TextBlock:
    type: str = "text"
    text: str = ""


@dataclass
class TurnResult:
    stop_reason: str  # "tool_use" or "end_turn"
    content: list  # list of ToolUseBlock | TextBlock


class ProviderUnavailable(Exception):
    pass


class ClaudeClient:
    """Claude via le SDK anthropic.

    - Claude Opus 5.5 réfléchit toujours (réflexion adaptative) ; l'effort
      « medium » est sa valeur par défaut, écrite ici pour qu'on la voie.
    - Les replis côté serveur (fallbacks « default ») renvoient la requête
      vers un autre modèle si un filtre de sécurité refuse à tort : le
      vendeur obtient une réponse au lieu d'un refus.
    - max_tokens couvre la réflexion et la réponse : 1 024 coupait la
      réflexion avant le moindre texte.
    """
    name = "claude"
    FALLBACK_BETA = "server-side-fallback-2026-07-01"

    def __init__(self, model="claude-opus-5-5", max_tokens=16000, effort="medium"):
        try:
            import anthropic
        except ImportError as e:
            raise ProviderUnavailable("anthropic SDK not installed") from e
        api_key = getattr(settings, "ANTHROPIC_API_KEY", None)
        if not api_key:
            raise ProviderUnavailable("ANTHROPIC_API_KEY not set")
        self._client = anthropic.Anthropic(api_key=api_key)
        self._model = model
        self._max_tokens = max_tokens
        self._effort = effort

    @staticmethod
    def _clean(messages):
        """Retire les clés internes (« _tool_name », utile au seul convertisseur
        Gemini) : l'API Claude refuse tout champ inconnu. Copie, sans toucher
        à l'historique local ni aux blocs renvoyés par le SDK."""
        cleaned = []
        for message in messages:
            content = message["content"]
            if isinstance(content, list):
                content = [
                    {k: v for k, v in block.items() if not k.startswith("_")}
                    if isinstance(block, dict) else block
                    for block in content
                ]
            cleaned.append({**message, "content": content})
        return cleaned

    def run_turn(self, *, system, tools, messages):
        response = self._client.beta.messages.create(
            model=self._model, max_tokens=self._max_tokens, system=system,
            tools=tools, messages=self._clean(messages),
            output_config={"effort": self._effort},
            betas=[self.FALLBACK_BETA], fallbacks="default",
        )
        return TurnResult(stop_reason=response.stop_reason, content=response.content)

    def assistant_message(self, content):
        """content: whatever run_turn returned in .content — pass straight
        through (blocs de réflexion compris : Claude les exige inchangés)."""
        return {"role": "assistant", "content": content}

    def generate_text(self, *, system, prompt):
        """Une réponse texte, sans outils (description de produit)."""
        response = self._client.beta.messages.create(
            model=self._model, max_tokens=self._max_tokens, system=system,
            messages=[{"role": "user", "content": prompt}],
            output_config={"effort": self._effort},
            betas=[self.FALLBACK_BETA], fallbacks="default",
        )
        return "".join(
            getattr(block, "text", "") for block in response.content
            if getattr(block, "type", None) == "text"
        )


class GeminiClient:
    """Google Gemini via the google-genai SDK. Free tier — see
    aistudio.google.com/apikey. Gemini's function-calling API differs from
    Anthropic's (camelCase, no cache_control, tool results go back as
    functionResponse parts, not a "tool_result" content block) — this class
    absorbs all of that so assistant.py never sees the difference."""
    name = "gemini"

    def __init__(self, model="gemini-3.6-flash"):
        try:
            from google import genai
        except ImportError as e:
            raise ProviderUnavailable("google-genai SDK not installed") from e
        api_key = getattr(settings, "GEMINI_API_KEY", None)
        if not api_key:
            raise ProviderUnavailable("GEMINI_API_KEY not set")
        self._genai = genai
        self._client = genai.Client(api_key=api_key)
        self._model = model

    @staticmethod
    def _to_gemini_tools(tools):
        from google.genai import types
        declarations = [
            types.FunctionDeclaration(
                name=t["name"], description=t["description"], parameters=t["input_schema"],
            )
            for t in tools
        ]
        return [types.Tool(function_declarations=declarations)]

    @staticmethod
    def _to_gemini_contents(messages):
        """Anthropic-shaped messages (role user/assistant, content = str,
        list of blocks, or tool_result list) -> Gemini `contents`."""
        from google.genai import types

        contents = []
        for msg in messages:
            role = "model" if msg["role"] == "assistant" else "user"
            content = msg["content"]
            if isinstance(content, str):
                contents.append(types.Content(role=role, parts=[types.Part(text=content)]))
                continue

            parts = []
            for block in content:
                btype = block.get("type") if isinstance(block, dict) else getattr(block, "type", None)
                if btype == "text":
                    text = block["text"] if isinstance(block, dict) else block.text
                    parts.append(types.Part(text=text))
                elif btype == "tool_use":
                    name = block["name"] if isinstance(block, dict) else block.name
                    args = block["input"] if isinstance(block, dict) else block.input
                    sig = block.get("thought_signature") if isinstance(block, dict) else getattr(block, "thought_signature", None)
                    parts.append(types.Part(
                        function_call=types.FunctionCall(name=name, args=args),
                        thought_signature=sig,
                    ))
                elif btype == "tool_result":
                    # Gemini has no tool_use_id round-trip; it matches
                    # function responses back to calls by name alone.
                    name = block.get("_tool_name", "tool")
                    result_text = block.get("content", "")
                    parts.append(types.Part(function_response=types.FunctionResponse(
                        name=name, response={"result": result_text},
                    )))
            contents.append(types.Content(role=role, parts=parts))
        return contents

    def run_turn(self, *, system, tools, messages):
        from google.genai import types

        response = self._client.models.generate_content(
            model=self._model,
            contents=self._to_gemini_contents(messages),
            config=types.GenerateContentConfig(
                system_instruction=system,
                tools=self._to_gemini_tools(tools),
            ),
        )
        candidate = response.candidates[0]
        content_blocks = []
        has_call = False
        for part in candidate.content.parts:
            if getattr(part, "function_call", None):
                has_call = True
                content_blocks.append(ToolUseBlock(
                    id=part.function_call.name,  # no native call-id; name stands in
                    name=part.function_call.name,
                    input=dict(part.function_call.args or {}),
                    thought_signature=getattr(part, "thought_signature", None),
                ))
            elif getattr(part, "text", None):
                content_blocks.append(TextBlock(text=part.text))
        stop_reason = "tool_use" if has_call else "end_turn"
        return TurnResult(stop_reason=stop_reason, content=content_blocks)

    def assistant_message(self, content):
        return {"role": "assistant", "content": content}

    def generate_text(self, *, system, prompt):
        """Une réponse texte, sans outils (description de produit)."""
        from google.genai import types

        response = self._client.models.generate_content(
            model=self._model,
            contents=prompt,
            config=types.GenerateContentConfig(system_instruction=system),
        )
        return response.text or ""


def get_client():
    """Picks the configured provider. LLM_PROVIDER=claude (ou anthropic)|gemini
    (defaults to gemini while there's no funded Anthropic key — see the
    module docstring)."""
    provider = (getattr(settings, "LLM_PROVIDER", "gemini") or "").strip().lower()
    if provider in ("claude", "anthropic"):
        return ClaudeClient()
    if provider == "gemini":
        return GeminiClient()
    raise ProviderUnavailable(f"Unknown LLM_PROVIDER: {provider}")


_TRANSCRIBE_PROMPT = """Ceci est un message vocal WhatsApp d'un vendeur \
sénégalais, en français ou en wolof (parfois un mélange des deux). \
Transcris-le et traduis-le entièrement en français. Réponds UNIQUEMENT \
avec le texte français final, sans commentaire, sans guillemets, sans \
préciser la langue d'origine."""


def transcribe_audio(audio_bytes, mime_type):
    """French or Wolof speech -> French text, via Gemini's native audio
    input (one call does transcription + translation together — see the
    phase-2 voice/Wolof rollout discussion). Returns None on failure or if
    no provider supports audio input (Claude's Messages API doesn't take
    raw audio, so this always uses Gemini regardless of LLM_PROVIDER)."""
    api_key = getattr(settings, "GEMINI_API_KEY", None)
    if not api_key:
        logger.error("GEMINI_API_KEY not set — cannot transcribe voice message")
        return None
    try:
        from google import genai
        from google.genai import types
    except ImportError:
        logger.error("google-genai SDK not installed — cannot transcribe voice message")
        return None

    try:
        client = genai.Client(api_key=api_key)
        response = client.models.generate_content(
            model="gemini-3.6-flash",
            contents=[types.Content(role="user", parts=[
                types.Part(text=_TRANSCRIBE_PROMPT),
                types.Part(inline_data=types.Blob(data=audio_bytes, mime_type=mime_type)),
            ])],
        )
        text = (response.text or "").strip()
        return text or None
    except Exception:
        logger.exception("Gemini audio transcription failed")
        return None
