"""AI-assisted content generation for vendors.

Currently: generate a product description from the product name plus a few
optional details. Uses the provider chosen by ``settings.LLM_PROVIDER`` (Claude
or Gemini, see catalog.services.llm_provider), like the WhatsApp assistant.
Output is sanitized to the same allow-list the rich-text editor uses before it
is returned.
"""

import logging

from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from vendors.access import VendorPermission, permitted_vendor_ids

from .sanitize import sanitize_rich_text, strip_code_fences
from .services.llm_provider import ProviderUnavailable, get_client

logger = logging.getLogger(__name__)

_MAX_NAME = 200
_MAX_CATEGORY = 120
_MAX_NOTES = 600

_SYSTEM = (
    "Tu es rédacteur produit pour Zayan, une plateforme sénégalaise où les "
    "commerçants vendent en ligne et en boutique. Tu écris des descriptions commerciales en français : "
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
        "n'invente ni ingrédient, ni matière, ni dimension, ni certification, ni résultat "
        "qui ne soit pas fourni."
    )
    return "\n".join(lines)


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def generate_product_description(request):
    if not permitted_vendor_ids(request.user, VendorPermission.PRODUCTS).exists():
        return Response({"detail": "Réservé aux vendeurs."}, status=status.HTTP_403_FORBIDDEN)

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
        client = get_client()
    except ProviderUnavailable:
        logger.warning("Description generation unavailable: no LLM provider configured")
        return Response(
            {"detail": "La génération IA n'est pas configurée sur ce serveur."},
            status=status.HTTP_503_SERVICE_UNAVAILABLE,
        )

    try:
        raw = client.generate_text(
            system=_SYSTEM, prompt=_build_prompt(name=name, category=category, notes=notes),
        ).strip()
    except Exception:
        logger.exception("Description generation failed (%s)", getattr(client, "name", "?"))
        return Response(
            {"detail": "La génération a échoué. Réessayez dans un instant."},
            status=status.HTTP_502_BAD_GATEWAY,
        )

    html = sanitize_rich_text(strip_code_fences(raw))
    if not html:
        return Response(
            {"detail": "Réponse vide, réessayez."}, status=status.HTTP_502_BAD_GATEWAY
        )
    return Response({"description": html})
