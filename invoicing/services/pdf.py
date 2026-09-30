"""Generates the invoice/proforma/credit-note PDF with ReportLab (pure
Python, no system libraries — see the WeasyPrint-vs-ReportLab decision for
why: the VPS has no Pango/Cairo and installing them isn't worth the risk on
a server shared with other clients' sites).
"""
import io

from django.core.files.base import ContentFile
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.platypus import (
    SimpleDocTemplate, Table, TableStyle, Paragraph, Spacer,
)
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.enums import TA_RIGHT

from .. import models as invoicing_models

BRAND_PRIMARY = colors.HexColor("#970046")
BRAND_ON_SURFACE_VARIANT = colors.HexColor("#594046")

DOCUMENT_TITLES = {
    invoicing_models.DocumentType.INVOICE: "FACTURE",
    invoicing_models.DocumentType.PROFORMA: "DEVIS PROFORMA",
    invoicing_models.DocumentType.CREDIT_NOTE: "AVOIR",
}


def fmt_fcfa(n) -> str:
    return f"{float(n):,.0f}".replace(",", " ") + " FCFA"


def _styles():
    styles = getSampleStyleSheet()
    styles.add(ParagraphStyle(name="DocTitle", fontSize=20, textColor=BRAND_PRIMARY, spaceAfter=2, leading=24))
    styles.add(ParagraphStyle(name="Small", fontSize=8.5, textColor=BRAND_ON_SURFACE_VARIANT, leading=12))
    styles.add(ParagraphStyle(name="SmallRight", parent=styles["Small"], alignment=TA_RIGHT))
    styles.add(ParagraphStyle(name="SectionLabel", fontSize=8, textColor=BRAND_ON_SURFACE_VARIANT, spaceAfter=2))
    return styles


def generate_pdf(document: "invoicing_models.InvoiceDocument") -> ContentFile:
    """Renders `document` to a PDF and returns it as a ContentFile — the
    caller decides whether/where to save it (document.pdf_file.save(...))."""
    vendor = document.vendor
    styles = _styles()
    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf, pagesize=A4,
        leftMargin=18 * mm, rightMargin=18 * mm, topMargin=16 * mm, bottomMargin=16 * mm,
    )
    story = []

    # --- Header: vendor identity (left) + document title/number (right) ---
    vendor_lines = [f"<b>{vendor.name}</b>"]
    if vendor.legal_address:
        vendor_lines.append(vendor.legal_address)
    if vendor.phone:
        vendor_lines.append(f"Tél : {vendor.phone}")
    if vendor.email:
        vendor_lines.append(vendor.email)
    if vendor.ninea:
        vendor_lines.append(f"NINEA : {vendor.ninea}")
    if vendor.rccm:
        vendor_lines.append(f"RCCM : {vendor.rccm}")
    vendor_para = Paragraph("<br/>".join(vendor_lines), styles["Small"])

    title = DOCUMENT_TITLES[document.document_type]
    doc_meta_lines = [
        f"<b>{title}</b>",
        f"N° {document.number}",
        f"Date d'émission : {document.issue_date.strftime('%d/%m/%Y')}",
    ]
    if document.document_type == invoicing_models.DocumentType.PROFORMA and document.validity_days:
        doc_meta_lines.append(f"Validité : {document.validity_days} jours")
    if document.due_date:
        doc_meta_lines.append(f"Échéance : {document.due_date.strftime('%d/%m/%Y')}")
    doc_meta_para = Paragraph("<br/>".join(doc_meta_lines), styles["SmallRight"])
    doc_title_para = Paragraph(title, styles["DocTitle"])

    header_table = Table(
        [[vendor_para, Paragraph("", styles["Small"])], [Paragraph("", styles["Small"]), doc_meta_para]],
        colWidths=[100 * mm, 74 * mm],
    )
    header_table.setStyle(TableStyle([("VALIGN", (0, 0), (-1, -1), "TOP")]))
    story.append(doc_title_para)
    story.append(Spacer(1, 4 * mm))
    story.append(header_table)
    story.append(Spacer(1, 8 * mm))

    # --- Client block ---
    client_lines = [f"<b>{document.client_name}</b>"]
    if document.client_address:
        client_lines.append(document.client_address)
    if document.client_phone:
        client_lines.append(document.client_phone)
    if document.client_email:
        client_lines.append(document.client_email)
    story.append(Paragraph("FACTURÉ À", styles["SectionLabel"]))
    story.append(Paragraph("<br/>".join(client_lines), styles["Small"]))
    story.append(Spacer(1, 8 * mm))

    # --- Line items ---
    rows = [["Description", "Qté", "Prix unitaire", "Total"]]
    for item in document.items.all():
        rows.append([
            item.description,
            f"{item.quantity:g}",
            fmt_fcfa(item.unit_price),
            fmt_fcfa(item.line_total),
        ])
    items_table = Table(rows, colWidths=[84 * mm, 20 * mm, 35 * mm, 35 * mm])
    items_table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#f3f4f5")),
        ("TEXTCOLOR", (0, 0), (-1, 0), BRAND_ON_SURFACE_VARIANT),
        ("FONTSIZE", (0, 0), (-1, -1), 9),
        ("ALIGN", (1, 0), (-1, -1), "RIGHT"),
        ("ALIGN", (0, 0), (0, -1), "LEFT"),
        ("LINEBELOW", (0, 0), (-1, 0), 0.5, colors.HexColor("#e0bec4")),
        ("LINEBELOW", (0, 1), (-1, -1), 0.25, colors.HexColor("#e1e3e4")),
        ("TOPPADDING", (0, 0), (-1, -1), 5),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
    ]))
    story.append(items_table)
    story.append(Spacer(1, 6 * mm))

    # --- Totals ---
    totals_rows = [
        ["Sous-total HT", fmt_fcfa(document.subtotal_ht)],
        [f"TVA ({document.tva_rate:g}%)", fmt_fcfa(document.tva_amount)],
        ["Total TTC", fmt_fcfa(document.total_ttc)],
    ]
    totals_table = Table(totals_rows, colWidths=[139 * mm, 35 * mm])
    totals_table.setStyle(TableStyle([
        ("ALIGN", (0, 0), (-1, -1), "RIGHT"),
        ("FONTSIZE", (0, 0), (-1, -2), 9.5),
        ("FONTSIZE", (0, -1), (-1, -1), 12),
        ("FONTNAME", (0, -1), (-1, -1), "Helvetica-Bold"),
        ("TEXTCOLOR", (0, -1), (-1, -1), BRAND_PRIMARY),
        ("LINEABOVE", (0, -1), (-1, -1), 0.75, BRAND_PRIMARY),
        ("TOPPADDING", (0, -1), (-1, -1), 6),
        ("TOPPADDING", (0, 0), (-1, -2), 3),
        ("BOTTOMPADDING", (0, 0), (-1, -2), 3),
    ]))
    story.append(totals_table)

    if document.notes:
        story.append(Spacer(1, 8 * mm))
        story.append(Paragraph("NOTES", styles["SectionLabel"]))
        story.append(Paragraph(document.notes, styles["Small"]))

    story.append(Spacer(1, 12 * mm))
    footer_bits = ["Document généré par Zayan."]
    if vendor.wave_number:
        footer_bits.append(f"Paiement Wave : {vendor.wave_number}")
    story.append(Paragraph(" · ".join(footer_bits), styles["Small"]))

    doc.build(story)
    buf.seek(0)
    return ContentFile(buf.read(), name=f"{document.number}.pdf")
