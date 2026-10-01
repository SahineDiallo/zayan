"""Odoo-style client import: upload a spreadsheet, map its columns to
Client fields (auto-guessed from the header text, adjustable by the
vendor), preview, then actually create the rows — skipping any row whose
phone number already exists for this vendor.
"""
import csv
import io
import unicodedata

import openpyxl

# (field key, French label) — "name" is the only field a row must have to be
# importable; everything else is optional, matching Client's own model.
FIELD_CHOICES = [
    ("name", "Nom du client"),
    ("phone", "Téléphone"),
    ("email", "Email"),
    ("address", "Adresse"),
    ("notes", "Notes"),
]
FIELD_KEYS = {key for key, _ in FIELD_CHOICES}

# Header text (normalized: lowercased, accents stripped) -> field key, for
# auto-guessing a vendor's own column names on upload.
_HEADER_HINTS = {
    "name": ["nom", "name", "client", "nom du client", "nom client", "customer", "full name"],
    "phone": ["telephone", "tel", "phone", "numero", "num", "mobile", "whatsapp", "gsm"],
    "email": ["email", "mail", "e-mail", "courriel"],
    "address": ["adresse", "address", "quartier", "localisation", "location"],
    "notes": ["notes", "note", "remarque", "remarques", "commentaire", "commentaires"],
}


def _normalize(text):
    text = unicodedata.normalize("NFKD", str(text or "")).encode("ascii", "ignore").decode().lower().strip()
    return text


def guess_mapping(headers):
    """headers: list of raw column header strings (in file order). Returns
    {header: field_key_or_None} — None means "Ignorer", the default for any
    column that doesn't look like a recognized field."""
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


def parse_uploaded_file(uploaded_file):
    """Returns (headers: list[str], rows: list[list[str]]) from an .xlsx or
    .csv upload. Only the first 500 data rows are read — this is a client
    address-book import, not a bulk data pipeline, and keeping the preview/
    import request bounded avoids a vendor accidentally uploading something
    far larger than intended."""
    name = (uploaded_file.name or "").lower()
    MAX_ROWS = 500

    if name.endswith(".csv"):
        raw = uploaded_file.read()
        try:
            text = raw.decode("utf-8-sig")
        except UnicodeDecodeError:
            text = raw.decode("latin-1")
        reader = csv.reader(io.StringIO(text))
        all_rows = list(reader)
        if not all_rows:
            raise ImportParseError("Le fichier est vide.")
        headers = [h.strip() for h in all_rows[0]]
        rows = all_rows[1:1 + MAX_ROWS]
        return headers, rows

    if name.endswith(".xlsx") or name.endswith(".xlsm"):
        try:
            wb = openpyxl.load_workbook(uploaded_file, read_only=True, data_only=True)
        except Exception as e:  # noqa: BLE001
            raise ImportParseError(f"Impossible de lire ce fichier Excel : {e}")
        sheet = wb.active
        all_rows = list(sheet.iter_rows(values_only=True))
        if not all_rows:
            raise ImportParseError("Le fichier est vide.")
        headers = [str(h).strip() if h is not None else "" for h in all_rows[0]]
        rows = [
            ["" if cell is None else str(cell).strip() for cell in row]
            for row in all_rows[1:1 + MAX_ROWS]
        ]
        return headers, rows

    raise ImportParseError("Format non supporté — utilisez un fichier .xlsx ou .csv.")


def import_rows(vendor, headers, rows, mapping):
    """mapping: {header: field_key_or_None}. Creates one Client per row that
    has a non-empty 'name' after mapping, skipping rows whose phone already
    exists for this vendor (reported, not silently dropped). Returns a
    summary dict."""
    from ..models import Client

    header_to_field = {h: f for h, f in mapping.items() if f in FIELD_KEYS}
    existing_phones = set(
        Client.objects.filter(vendor=vendor).exclude(phone="").values_list("phone", flat=True)
    )

    created = 0
    skipped_duplicate = []
    skipped_no_name = 0
    seen_phones_this_batch = set()

    to_create = []
    for row_index, row in enumerate(rows, start=2):  # row 1 is the header
        values = {}
        for col_index, header in enumerate(headers):
            field = header_to_field.get(header)
            if not field or col_index >= len(row):
                continue
            values[field] = (row[col_index] or "").strip() if isinstance(row[col_index], str) else (row[col_index] or "")

        name = (values.get("name") or "").strip()
        if not name:
            skipped_no_name += 1
            continue

        phone = (values.get("phone") or "").strip()
        if phone and (phone in existing_phones or phone in seen_phones_this_batch):
            skipped_duplicate.append({"row": row_index, "name": name, "phone": phone})
            continue
        if phone:
            seen_phones_this_batch.add(phone)

        to_create.append(Client(
            vendor=vendor,
            name=name,
            phone=phone,
            email=(values.get("email") or "").strip(),
            address=(values.get("address") or "").strip(),
            notes=(values.get("notes") or "").strip(),
        ))

    if to_create:
        Client.objects.bulk_create(to_create)
        created = len(to_create)

    return {
        "created": created,
        "skipped_duplicate": skipped_duplicate,
        "skipped_duplicate_count": len(skipped_duplicate),
        "skipped_no_name": skipped_no_name,
    }
