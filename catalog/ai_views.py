"""AI-assisted content generation for vendors.

Currently: generate a product description from the product name plus a few
optional details. Calls the Anthropic API (Claude); the key is read from
``settings.ANTHROPIC_API_KEY``. Output is sanitized to the same allow-list the
rich-text editor uses before it is returned.
"""

import logging

from django.conf import settings
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from vendors.access import VendorPermission, permitted_vendor_ids

from .sanitize import sanitize_rich_text, strip_code_fences

logger = logging.getLogger(__name__)

_MODEL = "claude-opus-5"
_MAX_TOKENS = 1200
_MAX_NAME = 200
_MAX_CATEGORY = 120
_MAX_NOTES = 600

_SYSTEM = (
    "Tu es rédacteur produit pour Zayan, une marketplace sénégalaise de produits "
    "de beauté et de soin. Tu écris des descriptions commerciales en français : "
    "claires, concrètes, engageantes, sans exagération ni promesse médicale. "
    "Tu réponds UNIQUEMENT avec du HTML simple limité à ces balises : "
    "<p>, <strong>, <em>, <ul>, <li>. Pas de titre, pas de Markdown, "
    "aucun texte en dehors du HTML."
)


def _build_prompt(*, name, category, notes):
    lines = [f"Nom du produit : {name}"]
    if category:
        lines.append(f"Catégorie : {category}")
    if notes:
        lines.append(f"Détails fournis par le vendeur : {notes}")
    lines.append("")
    lines.append(
        "Rédige 2 courts paragraphes (2 à 3 phrases chacun) présentant le produit "
        "et son usage, puis une liste <ul> de 3 à 5 bénéfices clés. Reste factuel : "
        "n'invente ni ingrédient, ni certification, ni résultat qui ne soit pas fourni."
    )
    return "\n".join(lines)


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def generate_product_description(request):
    if not permitted_vendor_ids(request.user, VendorPermission.PRODUCTS).exists():
        return Response({"detail": "Réservé aux vendeurs."}, status=status.HTTP_403_FORBIDDEN)

    api_key = getattr(settings, "ANTHROPIC_API_KEY", None)
    if not api_key:
        return Response(
            {"detail": "La génération IA n'est pas configurée sur ce serveur."},
            status=status.HTTP_503_SERVICE_UNAVAILABLE,
        )

    data = request.data or {}
    name = str(data.get("name") or "").strip()[:_MAX_NAME]
    category = str(data.get("category") or "").strip()[:_MAX_CATEGORY]
    notes = str(data.get("notes") or "").strip()[:_MAX_NOTES]
    if len(name) < 2:
        return Response(
            {"detail": "Indiquez d'abord le nom du produit."},
            status=status.HTTP_400_BAD_REQUEST,
        )

    try:
        import anthropic
    except ImportError:
        logger.error("anthropic SDK not installed — cannot generate description")
        return Response(
            {"detail": "La génération IA n'est pas disponible."},
            status=status.HTTP_503_SERVICE_UNAVAILABLE,
        )

    try:
        client = anthropic.Anthropic(api_key=api_key)
        message = client.messages.create(
            model=_MODEL,
            max_tokens=_MAX_TOKENS,
            system=_SYSTEM,
            messages=[{"role": "user", "content": _build_prompt(name=name, category=category, notes=notes)}],
        )
    except Exception:
        logger.exception("Anthropic description generation failed")
        return Response(
            {"detail": "La génération a échoué. Réessayez dans un instant."},
            status=status.HTTP_502_BAD_GATEWAY,
        )

    raw = "".join(
        getattr(block, "text", "")
        for block in getattr(message, "content", [])
        if getattr(block, "type", None) == "text"
    ).strip()
    html = sanitize_rich_text(strip_code_fences(raw))
    if not html:
        return Response(
            {"detail": "Réponse vide, réessayez."}, status=status.HTTP_502_BAD_GATEWAY
        )
    return Response({"description": html})
