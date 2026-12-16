"""Odoo-style product import, same shape as invoicing/services/import_clients.py:
upload a spreadsheet, map its columns to Product/ProductVariant fields
(auto-guessed from header text, adjustable by the vendor), preview, then
actually create the rows.

Unlike the client import, a product spans potentially MANY rows: each row
is one ProductVariant, and consecutive rows sharing the same (normalized)
product name are grouped into a single Product — a vendor listing "T-shirt
Bleu" in S/M/L writes one row per size, same product name repeated. A
single-variant product is just a group of one.

Category is required and must match an existing Category by name exactly
(normalized) — never auto-created, since Category is a curated, shared,
hierarchical taxonomy (tree_path/level) that a typo or free-text import
would silently corrupt. Fournisseur and Unit are optional lookups: a
non-matching name just leaves that field blank rather than rejecting the
row, since both are optional FKs on Product.

Deliberately never sets sku/barcode on a created ProductVariant — both are
left blank so ProductVariant.save()'s own auto-generation and collision-
retry logic runs exactly as it does for a product created by hand in the
dashboard. This also means rows can't go through Product.objects.bulk_create
the way the client import does (bulk_create bypasses save() entirely) —
each Product/ProductVariant is saved individually instead.
"""
import csv
import io
import unicodedata
from decimal import Decimal, InvalidOperation
from urllib.parse import urlparse

import requests
from django.core.files.base import ContentFile
from django.db import transaction

import openpyxl

# (field key, French label) — "name", "category", and "price" are the only
# fields a row must have to be importable; everything else is optional.
FIELD_CHOICES = [
    ("name", "Nom du produit"),
    ("description", "Description"),
    ("category", "Catégorie"),
    ("fournisseur", "Fournisseur"),
    ("unit", "Unité"),
    ("sku", "Référence (SKU)"),
    ("size", "Taille"),
    ("color", "Couleur"),
    ("price", "Prix"),
    ("promo_price", "Prix promo"),
    ("stock", "Stock"),
    ("image_url", "Image (URL)"),
]
FIELD_KEYS = {key for key, _ in FIELD_CHOICES}
REQUIRED_FIELDS = {"name", "category", "price"}

_HEADER_HINTS = {
    "name": ["nom", "name", "produit", "nom du produit", "article", "designation", "désignation"],
    "description": ["description", "desc"],
    "category": ["categorie", "category", "rayon"],
    "fournisseur": ["fournisseur", "marque", "supplier", "brand"],
    "unit": ["unite", "unit", "mesure"],
    "sku": ["sku", "reference", "référence", "ref"],
    "size": ["taille", "size", "pointure"],
    "color": ["couleur", "color", "coloris"],
    "price": ["prix", "price", "tarif", "prix de vente"],
    "promo_price": ["promo", "prix promo", "prix promotionnel", "solde"],
    "stock": ["stock", "quantite", "quantité", "qty"],
    "image_url": ["image", "photo", "image url", "url image", "visuel", "picture"],
}

MAX_ROWS = 2000

# An untrusted, vendor-supplied URL — bounded strictly: short timeout so one
# dead/slow host can't stall the whole (synchronous, no job queue in this
# codebase) import request, a real byte cap enforced while streaming (not
# just a header check, which a server can lie about), and a content-type
# allowlist so this never silently saves an HTML error page or SVG/script
# payload as if it were a product photo.
IMAGE_FETCH_TIMEOUT = 8
MAX_IMAGE_BYTES = 8 * 1024 * 1024  # 8 MB
ALLOWED_IMAGE_CONTENT_TYPES = {"image/jpeg", "image/png", "image/webp", "image/gif"}


class ImageDownloadError(Exception):
    pass


def _download_image(url):
    """Fetch an image URL for the import — raises ImageDownloadError with a
    human-readable French reason on any failure, never silently returns
    something unusable. Streamed so MAX_IMAGE_BYTES is enforced against the
    real transferred size, not a (spoofable) Content-Length header."""
    parsed = urlparse(url)
    if parsed.scheme not in ("http", "https"):
        raise ImageDownloadError("l'URL doit commencer par http:// ou https://.")

    try:
        resp = requests.get(url, timeout=IMAGE_FETCH_TIMEOUT, stream=True)
    except requests.RequestException as e:
        raise ImageDownloadError(f"échec de téléchargement ({e.__class__.__name__}).") from e

    try:
        if not resp.ok:
            raise ImageDownloadError(f"le serveur a répondu {resp.status_code}.")

        content_type = (resp.headers.get("Content-Type") or "").split(";")[0].strip().lower()
        if content_type not in ALLOWED_IMAGE_CONTENT_TYPES:
            raise ImageDownloadError(f"type de fichier non supporté ({content_type or 'inconnu'}).")

        chunks = []
        total = 0
        for chunk in resp.iter_content(chunk_size=65536):
            total += len(chunk)
            if total > MAX_IMAGE_BYTES:
                raise ImageDownloadError("image trop volumineuse (max 8 Mo).")
            chunks.append(chunk)
        return b"".join(chunks), content_type
    finally:
        resp.close()


def _image_filename(url, content_type):
    ext = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif"}.get(content_type, "jpg")
    base = urlparse(url).path.rsplit("/", 1)[-1] or "image"
    base = "".join(c for c in base if c.isalnum() or c in "-_")[:40] or "image"
    return f"{base}.{ext}"


def _normalize(text):
    # Apostrophe typographique (’) ramenée à l'apostrophe droite : sinon
    # l'encodage ASCII la supprime et « Boucles d’oreilles » ne correspond
    # plus à « Boucles d'oreilles » tapé dans un fichier.
    text = str(text or "").replace("\u2019", "'").replace("\u2018", "'")
    return unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode().lower().strip()


def guess_mapping(headers):
    """headers: list of raw column header strings (in file order). Returns
    {header: field_key_or_None} — None means "Ignorer"."""
    mapping = {}
    used_fields = set()
    for header in headers:
        normalized = _normalize(header)
        matched = None
        for field_key, hints in _HEADER_HINTS.items():
            if field_key in used_fields:
                continue
            if normalized in hints or any(hint in normalized for hint in hints):
                matched = field_key
                break
        mapping[header] = matched
        if matched:
            used_fields.add(matched)
    return mapping


class ImportParseError(Exception):
    pass


# Lignes examinées pour trouver celle des titres de colonnes.
HEADER_SEARCH_ROWS = 10


def _cell_text(cell):
    return "" if cell is None else str(cell).strip()


def _split_header(all_rows):
    """Sépare la ligne des titres des lignes de données. Un fichier soigné
    commence souvent par un titre, un sous-titre ou une ligne vide : la ligne
    des titres est la première (parmi les dix premières) où au moins deux
    cellules ressemblent à un nom de colonne connu ; à défaut, la première
    ligne non vide. Les lignes vides sont ignorées."""
    rows = [[_cell_text(cell) for cell in row] for row in all_rows]
    filled = [index for index, row in enumerate(rows) if any(row)]
    if not filled:
        raise ImportParseError("Le fichier est vide.")
    header_index = filled[0]
    for index in filled[:HEADER_SEARCH_ROWS]:
        known = sum(1 for field in guess_mapping([c for c in rows[index] if c]).values() if field)
        if known >= 2:
            header_index = index
            break
    data = [row for row in rows[header_index + 1:] if any(row)]
    return rows[header_index], data[:MAX_ROWS]


def parse_uploaded_file(uploaded_file):
    """Returns (headers: list[str], rows: list[list[str]]) from an .xlsx or
    .csv upload. Capped at MAX_ROWS data rows (a product catalog import is
    larger in practice than the client address-book import, hence the
    higher cap than import_clients.py's 500 — but still bounded)."""
    name = (uploaded_file.name or "").lower()

    if name.endswith(".csv"):
        raw = uploaded_file.read()
        try:
            text = raw.decode("utf-8-sig")
        except UnicodeDecodeError:
            text = raw.decode("latin-1")
        reader = csv.reader(io.StringIO(text))
        return _split_header(list(reader))

    if name.endswith(".xlsx") or name.endswith(".xlsm"):
        try:
            wb = openpyxl.load_workbook(uploaded_file, read_only=True, data_only=True)
        except Exception as e:  # noqa: BLE001
            raise ImportParseError(f"Impossible de lire ce fichier Excel : {e}")
        sheet = wb.active
        return _split_header(sheet.iter_rows(values_only=True))

    raise ImportParseError("Format non supporté — utilisez un fichier .xlsx ou .csv.")


def _row_values(headers, row, header_to_field):
    values = {}
    for col_index, header in enumerate(headers):
        field = header_to_field.get(header)
        if not field or col_index >= len(row):
            continue
        cell = row[col_index]
        values[field] = cell.strip() if isinstance(cell, str) else ("" if cell is None else str(cell).strip())
    return values


def _parse_decimal(raw):
    """Accepts "1500", "1500.00", "1 500", "1500,00" (French decimal comma)
    — returns None if blank, raises ValueError if unparseable."""
    raw = (raw or "").strip().replace(" ", "").replace(" ", "")
    if not raw:
        return None
    raw = raw.replace(",", ".")
    try:
        return Decimal(raw)
    except InvalidOperation:
        raise ValueError(raw)


def _parse_int(raw):
    raw = (raw or "").strip().replace(" ", "").replace(" ", "")
    if not raw:
        return 0
    try:
        return int(Decimal(raw.replace(",", ".")))
    except InvalidOperation:
        raise ValueError(raw)


def import_rows(vendor, headers, rows, mapping):
    """mapping: {header: field_key_or_None}. Groups consecutive rows sharing
    the same (normalized) product name into one Product, each row within a
    group becoming one ProductVariant. Returns a summary dict with itemized
    per-row errors — a bad row is skipped, not fatal to the whole import."""
    from ..models import Category, Fournisseur, Product, ProductType, ProductVariant, Unit

    header_to_field = {h: f for h, f in mapping.items() if f in FIELD_KEYS}

    # Category is required and must already exist — pre-load by normalized
    # name so a typo surfaces as a clear per-row error instead of a
    # malformed tree node. Fournisseur/Unit are optional: no match just
    # means that field stays blank, never a rejection.
    categories_by_name = {_normalize(c.name): c for c in Category.objects.all()}
    fournisseurs_by_name = {_normalize(f.name): f for f in Fournisseur.objects.all()}
    units_by_name = {_normalize(u.name): u for u in Unit.objects.all()}

    created_products = 0
    created_variants = 0
    errors = []  # [{row, reason}]

    # First pass: parse + validate every row, grouping by normalized product
    # name (consecutive only — matches the "one row per variant, same name
    # repeated" file shape rather than requiring a sort that could reorder
    # a vendor's intentional listing order).
    groups = []  # [{name, description, category, fournisseur, unit, variants: [...]}]
    current_key = None
    current_group = None

    for row_index, row in enumerate(rows, start=2):  # row 1 is the header
        values = _row_values(headers, row, header_to_field)

        name = (values.get("name") or "").strip()
        if not name:
            errors.append({"row": row_index, "reason": "Nom du produit manquant."})
            continue

        category_name = (values.get("category") or "").strip()
        category = categories_by_name.get(_normalize(category_name)) if category_name else None
        price_raw = values.get("price")
        try:
            price = _parse_decimal(price_raw)
        except ValueError:
            errors.append({"row": row_index, "reason": f"Prix invalide : « {price_raw} »."})
            continue
        if price is None:
            errors.append({"row": row_index, "reason": "Prix manquant."})
            continue

        key = _normalize(name)
        is_new_product_row = current_key != key
        if is_new_product_row:
            if not category_name:
                errors.append({"row": row_index, "reason": "Catégorie manquante."})
                continue
            if category is None:
                errors.append({"row": row_index, "reason": f"Catégorie introuvable : « {category_name} »."})
                continue

        try:
            promo_price = _parse_decimal(values.get("promo_price"))
        except ValueError:
            errors.append({"row": row_index, "reason": f"Prix promo invalide : « {values.get('promo_price')} »."})
            continue
        try:
            stock = _parse_int(values.get("stock"))
        except ValueError:
            errors.append({"row": row_index, "reason": f"Stock invalide : « {values.get('stock')} »."})
            continue
        if stock < 0:
            errors.append({"row": row_index, "reason": "Le stock ne peut pas être négatif."})
            continue

        variant_data = {
            "row": row_index,
            "sku": (values.get("sku") or "").strip(),
            "size": (values.get("size") or "").strip(),
            "color": (values.get("color") or "").strip(),
            "price": price,
            "promo_price": promo_price,
            "stock": stock,
        }

        if is_new_product_row:
            fournisseur_name = (values.get("fournisseur") or "").strip()
            unit_name = (values.get("unit") or "").strip()
            current_group = {
                "name": name,
                "description": (values.get("description") or "").strip(),
                "category": category,
                "fournisseur": fournisseurs_by_name.get(_normalize(fournisseur_name)) if fournisseur_name else None,
                "unit": units_by_name.get(_normalize(unit_name)) if unit_name else None,
                "image_url": (values.get("image_url") or "").strip(),
                "row": row_index,
                "variants": [variant_data],
            }
            groups.append(current_group)
            current_key = key
        else:
            current_group["variants"].append(variant_data)

    # Avant de créer quoi que ce soit : le fichier doit tenir dans l'offre.
    # Un import partiel laisserait la boutique deviner quels produits manquent.
    from vendors.entitlements import PlanLimitReached, check_limit, used_count

    used = used_count(vendor, "products")
    try:
        check_limit(vendor, "products", used, adding=len(groups))
    except PlanLimitReached as exc:
        left = max(exc.detail["limit"] - used, 0)
        exc.detail["detail"] += f" Ce fichier en contient {len(groups)}, vous pouvez encore en ajouter {left}."
        raise

    # Second pass: actually create. Each Product/ProductVariant is saved
    # individually (not bulk_create) so their own save() methods run —
    # slug/new_until on Product, sku/barcode auto-generation on
    # ProductVariant. Each group is wrapped in its own atomic transaction: a
    # failure partway through (e.g. a duplicate explicit SKU on the second
    # variant) must not leave an orphaned Product with zero variants
    # committed — the whole group rolls back and is reported as one error,
    # while every OTHER group in the file still gets its own independent
    # attempt (partial success is per-GROUP, not per-row).
    warnings = []  # [{row, reason}] — the product WAS created despite this
    for group in groups:
        # Downloaded BEFORE opening the transaction: a slow/dead image host
        # must never hold a DB transaction open while we wait on it. A
        # failure here downgrades to a warning — the product is still worth
        # creating from its name/category/price/stock alone.
        image_bytes = None
        image_content_type = None
        if group["image_url"]:
            try:
                image_bytes, image_content_type = _download_image(group["image_url"])
            except ImageDownloadError as e:
                warnings.append({
                    "row": group["row"],
                    "reason": f"Image non récupérée pour « {group['name']} » : {e}",
                })

        try:
            with transaction.atomic():
                product = Product.objects.create(
                    vendor=vendor,
                    name=group["name"],
                    description=group["description"],
                    category=group["category"],
                    fournisseur=group["fournisseur"],
                    unit=group["unit"],
                    product_type=ProductType.VARIABLE if len(group["variants"]) > 1 else ProductType.SIMPLE,
                    is_active=False,  # imported as drafts — vendor reviews/publishes, same as duplicate()
                )
                if image_bytes:
                    product.image.save(
                        _image_filename(group["image_url"], image_content_type),
                        ContentFile(image_bytes), save=True,
                    )
                for v in group["variants"]:
                    ProductVariant.objects.create(
                        product=product,
                        sku=v["sku"] or None,  # blank -> None so save() still treats it as unset, not a literal '' collision
                        price=v["price"],
                        promo_price=v["promo_price"],
                        stock=v["stock"],
                        size=v["size"],
                        color=v["color"],
                    )
            created_products += 1
            created_variants += len(group["variants"])
        except Exception as e:  # noqa: BLE001
            rows_in_group = [v["row"] for v in group["variants"]]
            errors.append({
                "row": rows_in_group[0],
                "reason": f"Échec de création du produit « {group['name']} » : {e}",
            })

    return {
        "created_products": created_products,
        "created_variants": created_variants,
        "errors": errors,
        "error_count": len(errors),
        "warnings": warnings,
        "warning_count": len(warnings),
    }
