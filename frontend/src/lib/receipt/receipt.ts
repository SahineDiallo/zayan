// Reçus imprimés depuis la caisse, les ventes et les livraisons : un seul
// modèle, trois formats de papier. Ticket de 80 mm par défaut, la largeur
// standard des imprimantes de caisse (72 mm imprimables).
//
// Fonctions pures, sans import : testées par `npm run test:storefront`.
// L'ouverture de la fenêtre et l'impression sont dans `print.ts`.

export type ReceiptFormat = '80' | '58' | 'A4';

export const RECEIPT_FORMATS: { value: ReceiptFormat; label: string }[] = [
  { value: '80', label: 'Ticket 80 mm' },
  { value: '58', label: 'Ticket 58 mm' },
  { value: 'A4', label: 'Feuille A4' },
];

export const DEFAULT_RECEIPT_FORMAT: ReceiptFormat = '80';

/** Largeur du reçu et marge intérieure de chaque côté (mm), taille du texte
 * (px). En A4, le reçu garde la largeur d'un ticket de 80 mm, centré. */
export const PAPER: Record<ReceiptFormat, { width: number; padding: number; fontSize: number }> = {
  '80': { width: 80, padding: 4, fontSize: 13 },
  '58': { width: 58, padding: 5, fontSize: 11.5 },
  A4: { width: 80, padding: 6, fontSize: 13 },
};

export function parseReceiptFormat(value: unknown): ReceiptFormat {
  return RECEIPT_FORMATS.some((f) => f.value === value) ? (value as ReceiptFormat) : DEFAULT_RECEIPT_FORMAT;
}

/** Règle @page : sur un rouleau, une seule page à la longueur du reçu (la
 * hauteur est mesurée une fois le reçu affiché) ; sinon une feuille A4. */
export function pageCss(format: ReceiptFormat, heightMm = 297): string {
  if (format === 'A4') return '@page { size: A4; margin: 15mm; }';
  return `@page { size: ${PAPER[format].width}mm ${Math.ceil(heightMm)}mm; margin: 0; }`;
}

export type ReceiptLine = {
  name: string;
  variant?: string;
  quantity: number;
  unitPrice: number;
  /** Remise sur la ligne, en FCFA. */
  discount: number;
  /** Montant de la ligne, remise déduite. */
  total: number;
};

export type SummaryRow = { label: string; value: string; strong?: boolean };

export type Receipt = {
  title: string;
  shop: { name: string; logo?: string | null; address?: string | null; phone?: string | null };
  /** Date de la vente (ISO), affichée à l'heure de Dakar. */
  date: string;
  reference: string;
  details: [label: string, value: string][];
  lines: ReceiptLine[];
  summary: SummaryRow[];
  note?: string;
  thanks: string;
};

const amount = (n: number) => Math.round(n).toLocaleString('fr-FR');

export function formatMoney(n: number): string {
  return `${amount(n)} FCFA`;
}

/** Totaux d'une vente : le sous-total et la remise n'apparaissent que si une
 * remise sur la commande sépare la somme des lignes du total payé. */
export function saleSummary(lines: ReceiptLine[], total: number): SummaryRow[] {
  const subtotal = lines.reduce((sum, l) => sum + l.total, 0);
  const discount = Math.round(subtotal - total);
  const totalRow = { label: 'Total', value: formatMoney(total), strong: true };
  if (discount <= 0) return [totalRow];
  return [
    { label: 'Sous-total', value: formatMoney(subtotal) },
    { label: 'Remise', value: `−${formatMoney(discount)}` },
    totalRow,
  ];
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string
));

function saleDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('fr-FR', {
    timeZone: 'Africa/Dakar', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
  }).format(date);
}

function lineHtml(l: ReceiptLine): string {
  const variant = l.variant ? ` <span class="variant">(${esc(l.variant)})</span>` : '';
  const discount = l.discount > 0 ? `<p class="disc">Remise −${formatMoney(l.discount)}</p>` : '';
  return `<li class="line">
      <p class="name">${esc(l.name)}${variant}</p>
      <p class="calc"><span>${l.quantity} × ${amount(l.unitPrice)}</span><span class="amount">${formatMoney(l.total)}</span></p>
      ${discount}
    </li>`;
}

function styles(format: ReceiptFormat): string {
  const { width, padding, fontSize } = PAPER[format];
  const a4 = format === 'A4';
  return `
  * { box-sizing: border-box; }
  html, body { margin: 0; background: #fff; color: #000; }
  body { font-family: -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; font-size: ${fontSize}px; line-height: 1.35; }
  .toolbar { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 6px; padding: 10px; border-bottom: 1px solid #000; font-size: 13px; }
  .toolbar button { font: inherit; padding: 6px 10px; border: 1px solid #000; border-radius: 6px; background: #fff; color: #000; cursor: pointer; }
  .toolbar button[aria-pressed="true"], .toolbar [data-action="print"] { background: #000; color: #fff; }
  .toolbar [data-action="print"] { margin-left: 8px; font-weight: 700; }
  .receipt { width: ${width}mm; padding: ${a4 ? 6 : 3}mm ${padding}mm; margin: 0 auto; box-sizing: border-box;${a4 ? ' border: 1px dashed #000;' : ''} font-variant-numeric: tabular-nums; }
  p, h1, h2, ul, dl, dd { margin: 0; padding: 0; }
  .head { text-align: center; }
  .logo { display: block; width: 14mm; height: 14mm; margin: 0 auto 2mm; border-radius: 50%; object-fit: cover; filter: grayscale(1); }
  h1 { font-size: 1.3em; font-weight: 800; overflow-wrap: anywhere; }
  .shop { font-size: 0.92em; }
  h2 { margin-top: 3mm; padding-top: 2mm; border-top: 1px dashed #000; font-size: 1em; font-weight: 700; }
  .meta { display: flex; flex-wrap: wrap; justify-content: space-between; column-gap: 2mm; font-size: 0.92em; }
  .meta span { white-space: nowrap; }
  .details { margin-top: 2mm; font-size: 0.92em; }
  .details div { display: flex; gap: 2mm; }
  .details dt { flex: none; font-weight: 700; }
  .details dd { overflow-wrap: anywhere; }
  .lines { list-style: none; margin-top: 2mm; border-top: 1px dashed #000; }
  .line { padding: 1.5mm 0; border-bottom: 1px dotted #000; break-inside: avoid; }
  .name { font-weight: 600; overflow-wrap: anywhere; }
  .variant { font-weight: 400; }
  .calc { display: flex; justify-content: space-between; gap: 2mm; }
  .amount { font-weight: 700; white-space: nowrap; }
  .disc { font-size: 0.92em; }
  .summary { margin-top: 2mm; }
  .row { display: flex; justify-content: space-between; gap: 2mm; padding: 0.5mm 0; }
  .row span:last-child { white-space: nowrap; }
  .row.total { margin-top: 1mm; padding-top: 1.5mm; border-top: 2px solid #000; font-size: 1.2em; font-weight: 800; }
  .note { margin-top: 2mm; padding: 1.5mm; border: 1px solid #000; font-size: 0.92em; }
  .thanks { margin-top: 4mm; text-align: center; font-weight: 600; }
  .brand { margin-top: 1mm; text-align: center; font-size: 0.85em; }
  @media screen { body { padding-bottom: 24px; } .receipt { margin-top: 16px; outline: 1px dashed #000; } }
  @media print { .toolbar { display: none !important; } .receipt { margin-top: 0; } }`;
}

function toolbar(format: ReceiptFormat): string {
  const buttons = RECEIPT_FORMATS.map((f) => (
    `<button type="button" data-format="${f.value}" aria-pressed="${f.value === format}">${f.label}</button>`
  )).join('');
  return `<div class="toolbar" role="toolbar" aria-label="Format du reçu">${buttons}<button type="button" data-action="print">Imprimer</button></div>`;
}

export function receiptHtml(receipt: Receipt, format: ReceiptFormat): string {
  const { shop } = receipt;
  const logo = shop.logo ? `<img class="logo" src="${esc(shop.logo)}" alt="" />` : '';
  const shopLines = [shop.address, shop.phone ? `Tél. ${shop.phone}` : '']
    .filter(Boolean).map((t) => `<p class="shop">${esc(t as string)}</p>`).join('');
  const details = receipt.details.filter(([, value]) => value)
    .map(([label, value]) => `<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`).join('');
  const summary = receipt.summary.map((r) => (
    `<p class="row${r.strong ? ' total' : ''}"><span>${esc(r.label)}</span><span>${esc(r.value)}</span></p>`
  )).join('');

  return `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${esc(receipt.title)} ${esc(receipt.reference)}</title>
<style id="page">${pageCss(format)}</style>
<style>${styles(format)}</style>
</head>
<body>
  ${toolbar(format)}
  <main class="receipt">
    <header class="head">
      ${logo}
      <h1>${esc(shop.name)}</h1>
      ${shopLines}
    </header>
    <h2>${esc(receipt.title)}</h2>
    <p class="meta"><span>${esc(saleDate(receipt.date))}</span><span>N° ${esc(receipt.reference)}</span></p>
    ${details ? `<dl class="details">${details}</dl>` : ''}
    <ul class="lines">
    ${receipt.lines.map(lineHtml).join('')}
    </ul>
    <div class="summary">${summary}</div>
    ${receipt.note ? `<p class="note">${esc(receipt.note)}</p>` : ''}
    <p class="thanks">${esc(receipt.thanks)}</p>
    <p class="brand">Zayan</p>
  </main>
</body>
</html>`;
}
