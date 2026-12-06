"""API de l'éditeur « Mon site » et page publique d'une boutique (spec §7).

Chaque adresse de l'éditeur reçoit `vendor` (paramètre d'adresse pour GET et
DELETE, corps pour POST et PUT), comme les bannières de l'ancien éditeur."""

import json

from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from PIL import Image
from rest_framework import status
from rest_framework.decorators import api_view, parser_classes, permission_classes
from rest_framework.exceptions import NotFound
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response

from vendors.access import VendorPermission, require_vendor_access
from vendors.entitlements import check_theme
from vendors.models import Vendor
from vendors.views import public_vendors

from .document import InvalidDocument, count_changes, starter_document, validate_document
from .models import StorefrontImage, StorefrontPage
from .resolve import _walk_images, resolve_page
from .sections import _as_uuid

MAX_IMAGE_BYTES = 5 * 1024 * 1024
IMAGE_FORMATS = {"JPEG", "PNG", "WEBP"}

CONFLICT = {
    "code": "draft_conflict",
    "detail": "Ce brouillon a été modifié ailleurs. Rechargez la page pour reprendre la dernière version.",
}


def _vendor(request, source):
    pk = _as_uuid(source.get("vendor"))
    if pk is None:
        raise NotFound("Boutique introuvable.")
    vendor = get_object_or_404(Vendor, pk=pk)
    require_vendor_access(request.user, vendor, VendorPermission.STOREFRONT)
    return vendor


def _page(vendor, lock=False):
    page = StorefrontPage.objects.filter(vendor=vendor)
    page = (page.select_for_update() if lock else page).first()
    if page is None:
        StorefrontPage.objects.get_or_create(vendor=vendor, defaults={"draft": starter_document(vendor)})
        page = StorefrontPage.objects.filter(vendor=vendor)
        page = (page.select_for_update() if lock else page).get()
    return page


def _invalid(exc):
    return Response({"code": "invalid_document", "detail": "Certains réglages sont à corriger.",
                     "errors": exc.errors}, status=status.HTTP_400_BAD_REQUEST)


def _version(value):
    try:
        return int(value)
    except (TypeError, ValueError):
        return None


def advice(vendor, document, request):
    """Conseils affichés sans bloquer la publication."""
    tips = []
    visible = [s for s in document["sections"] if not s.get("hidden")]
    if not any(s["type"] == "hero" for s in visible):
        tips.append({"section_id": None,
                     "message": "Ajoutez une grande bannière : c’est la première chose que voient vos clientes."})
    for s in visible:
        if s["type"] == "hero" and any(not slide.get("image") for slide in s["settings"]["slides"]):
            tips.append({"section_id": s["id"], "message": "Une diapositive n’a pas d’image."})
        if any(not ref.get("alt") for ref in _walk_images([s])):
            tips.append({"section_id": s["id"], "message": "Décrivez vos images : cela aide les personnes "
                                                           "malvoyantes et le référencement."})
    shown = {s["id"] for s in resolve_page(vendor, document, request)["sections"]}
    for s in visible:
        if s["id"] not in shown:
            tips.append({"section_id": s["id"],
                         "message": "Cette section n’apparaîtra pas : elle n’a plus rien à montrer."})
    return tips


def _state(page, request):
    return {
        "version": page.draft_version,
        "published_at": page.published_at,
        "unpublished_changes": count_changes(page.draft, page.published),
        "advice": advice(page.vendor, page.draft, request),
    }


@api_view(["GET", "PUT"])
@permission_classes([IsAuthenticated])
def draft(request):
    if request.method == "GET":
        vendor = _vendor(request, request.query_params)
        page = _page(vendor)
        return Response({"document": page.draft, **_state(page, request)})

    vendor = _vendor(request, request.data)
    try:
        clean = validate_document(vendor, request.data.get("document"))
    except InvalidDocument as exc:
        return _invalid(exc)
    with transaction.atomic():
        page = _page(vendor, lock=True)
        if _version(request.data.get("version")) != page.draft_version:
            return Response(CONFLICT, status=status.HTTP_409_CONFLICT)
        # Un thème hors de l'offre ne se choisit pas, mais celui déjà en place
        # se garde après une descente : le marchand continue de modifier son brouillon.
        if clean["theme"] != page.draft.get("theme"):
            check_theme(vendor, clean["theme"])
        page.draft = clean
        page.draft_version += 1
        page.save(update_fields=["draft", "draft_version", "updated_at"])
    return Response(_state(page, request))


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def publish(request):
    vendor = _vendor(request, request.data)
    with transaction.atomic():
        page = _page(vendor, lock=True)
        if _version(request.data.get("version")) != page.draft_version:
            return Response(CONFLICT, status=status.HTTP_409_CONFLICT)
        try:
            clean = validate_document(vendor, page.draft)
        except InvalidDocument as exc:
            return _invalid(exc)
        page.draft = page.published = clean
        page.published_at = timezone.now()
        page.published_by = request.user
        page.save(update_fields=["draft", "published", "published_at", "published_by", "updated_at"])
    return Response({"published_at": page.published_at})


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def discard(request):
    vendor = _vendor(request, request.data)
    with transaction.atomic():
        page = _page(vendor, lock=True)
        page.draft = page.published or starter_document(vendor)
        page.draft_version += 1
        page.save(update_fields=["draft", "draft_version", "updated_at"])
    return Response({"document": page.draft, **_state(page, request)})


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def preview(request):
    vendor = _vendor(request, request.data)
    try:
        clean = validate_document(vendor, request.data.get("document"))
    except InvalidDocument as exc:
        return _invalid(exc)
    return Response(resolve_page(vendor, clean, request))


@api_view(["GET"])
@permission_classes([AllowAny])
def public_storefront(request, slug):
    vendor = get_object_or_404(public_vendors(), slug=slug)
    page = StorefrontPage.objects.filter(vendor=vendor).first()
    document = page.published if page and page.published else starter_document(vendor)
    return Response(resolve_page(vendor, document, request))


# --- Médiathèque --------------------------------------------------------------

def _image_json(image, request):
    return {"id": str(image.pk), "url": request.build_absolute_uri(image.image.url),
            "width": image.width, "height": image.height}


def _bad_image(message):
    return Response({"code": "invalid_image", "detail": message}, status=status.HTTP_400_BAD_REQUEST)


@api_view(["GET", "POST"])
@permission_classes([IsAuthenticated])
@parser_classes([MultiPartParser, FormParser, JSONParser])
def images(request):
    if request.method == "GET":
        vendor = _vendor(request, request.query_params)
        return Response([_image_json(i, request) for i in StorefrontImage.objects.filter(vendor=vendor)])

    vendor = _vendor(request, request.data)
    upload = request.FILES.get("image")
    if upload is None:
        return _bad_image("Choisissez une image.")
    if upload.size > MAX_IMAGE_BYTES:
        return _bad_image("L’image dépasse 5 Mo. Choisissez une image plus légère.")
    try:
        with Image.open(upload) as probe:
            image_format = probe.format
            pixels = probe.width * probe.height
            probe.verify()
    except Exception:  # fichier illisible, piégé ou trop grand en pixels
        return _bad_image("Ce fichier n’est pas une image lisible.")
    # Pillow ne refuse qu'au-delà de deux fois sa limite : entre les deux, il se contente d'avertir.
    if pixels > Image.MAX_IMAGE_PIXELS:
        return _bad_image("L’image est trop grande. Réduisez-la avant de l’envoyer.")
    if image_format not in IMAGE_FORMATS:
        return _bad_image("Formats acceptés : JPEG, PNG ou WebP.")
    upload.seek(0)
    image = StorefrontImage(vendor=vendor, image=upload)
    image.save()
    return Response(_image_json(image, request), status=status.HTTP_201_CREATED)


@api_view(["DELETE"])
@permission_classes([IsAuthenticated])
def image_detail(request, pk):
    vendor = _vendor(request, request.query_params)
    image = get_object_or_404(StorefrontImage, pk=pk, vendor=vendor)
    page = StorefrontPage.objects.filter(vendor=vendor).first()
    documents = json.dumps([page.draft, page.published]) if page else ""
    if str(image.pk) in documents:
        return Response({"code": "image_in_use",
                         "detail": "Cette image est utilisée sur votre site. Retirez-la d’abord de ses sections."},
                        status=status.HTTP_409_CONFLICT)
    image.delete()
    return Response(status=status.HTTP_204_NO_CONTENT)
