import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  PAPER, RECEIPT_FORMATS, formatMoney, pageCss, parseReceiptFormat, receiptHtml, saleSummary,
  type Receipt, type ReceiptLine,
} from './receipt.js';

const line = (over: Partial<ReceiptLine> = {}): ReceiptLine => ({
  name: 'Beurre de karité', quantity: 2, unitPrice: 5000, discount: 0, total: 10000, ...over,
});

const receipt = (over: Partial<Receipt> = {}): Receipt => ({
  title: 'Reçu de vente',
  shop: { name: 'Jànq-bi', address: 'Médina, Dakar', phone: '77 000 00 00' },
  date: '2026-12-01T09:05:00Z',
  reference: 'ZAY-0042',
  details: [['Client', 'Awa'], ['Paiement', 'Espèces']],
  lines: [line()],
  summary: [{ label: 'Total', value: formatMoney(10000), strong: true }],
  thanks: 'Merci de votre achat !',
  ...over,
});

test('format du reçu : 80 mm par défaut, 58 mm et A4 reconnus', () => {
  assert.equal(parseReceiptFormat('58'), '58');
  assert.equal(parseReceiptFormat('A4'), 'A4');
  assert.equal(parseReceiptFormat('80'), '80');
  assert.equal(parseReceiptFormat(null), '80');
  assert.equal(parseReceiptFormat('n’importe quoi'), '80');
  assert.deepEqual(RECEIPT_FORMATS.map((f) => f.value), ['80', '58', 'A4']);
});

test('largeur imprimée : 72 mm sur un ticket de 80 mm, 48 mm sur un ticket de 58 mm', () => {
  assert.equal(PAPER['80'].width - 2 * PAPER['80'].padding, 72);
  assert.equal(PAPER['58'].width - 2 * PAPER['58'].padding, 48);
  const html = receiptHtml(receipt(), '80');
  assert.match(html, /\.receipt\s*\{[^}]*width:\s*80mm/);
  assert.match(html, /\.receipt\s*\{[^}]*padding:\s*3mm 4mm/);
  assert.match(html, /box-sizing:\s*border-box/);
});

test('page : une seule page à la longueur du reçu, A4 pour l’imprimante de bureau', () => {
  assert.match(pageCss('80', 123.2), /size:\s*80mm 124mm/);
  assert.match(pageCss('58', 90), /size:\s*58mm 90mm/);
  assert.match(pageCss('80'), /size:\s*80mm 297mm/);
  assert.match(pageCss('A4', 50), /size:\s*A4/);
  assert.match(pageCss('80', 100), /margin:\s*0/);
});

test('A4 : reçu de 80 mm centré et encadré pour être découpé', () => {
  const html = receiptHtml(receipt(), 'A4');
  assert.match(html, /\.receipt\s*\{[^}]*width:\s*80mm/);
  assert.match(html, /\.receipt\s*\{[^}]*margin:\s*0 auto/);
  assert.match(html, /\.receipt\s*\{[^}]*border:\s*1px dashed #000/);
});

test('texte noir uniquement : rien de gris qui ressortirait pâle sur une imprimante thermique', () => {
  const html = receiptHtml(receipt(), '80');
  const colors = html.match(/#[0-9a-f]{3,6}\b/gi) ?? [];
  assert.ok(colors.length > 0);
  for (const c of colors) assert.ok(/^#(000|000000|fff|ffffff)$/i.test(c), `couleur ${c}`);
});

test('date de la vente, à l’heure de Dakar, et non la date d’impression', () => {
  assert.match(receiptHtml(receipt(), '80'), /01\/12\/2026 09:05/);
});

test('montants en francs CFA avec séparateur de milliers', () => {
  assert.match(formatMoney(10000), /^10\s000\sFCFA$/);
  assert.match(formatMoney(1234567.6), /^1\s234\s568\sFCFA$/);
});

test('ligne : nom, variante, quantité × prix unitaire, remise et total', () => {
  const html = receiptHtml(receipt({
    lines: [line({ variant: '250 ml', quantity: 3, unitPrice: 2000, discount: 500, total: 5500 })],
  }), '80');
  assert.match(html, /Beurre de karité/);
  assert.match(html, /250 ml/);
  assert.match(html, /3 × 2\s000/);
  assert.match(html, /Remise −500\sFCFA/);
  assert.match(html, /5\s500\sFCFA/);
});

test('en-tête : nom, adresse, téléphone, référence et détails de la boutique', () => {
  const html = receiptHtml(receipt(), '80');
  for (const text of ['Jànq-bi', 'Médina, Dakar', 'Tél. 77 000 00 00', 'ZAY-0042', 'Client', 'Awa', 'Espèces', 'Merci de votre achat !']) {
    assert.ok(html.includes(text), text);
  }
  assert.match(html, /<title>Reçu de vente ZAY-0042<\/title>/);
});

test('textes du marchand échappés', () => {
  const html = receiptHtml(receipt({
    shop: { name: '<script>x</script>', logo: 'https://exemple.sn/a.png" onerror="x' },
    lines: [line({ name: 'Savon & "huile"' })],
  }), '80');
  assert.ok(!html.includes('<script>x'));
  assert.ok(html.includes('&lt;script&gt;x'));
  assert.ok(html.includes('Savon &amp; &quot;huile&quot;'));
  assert.ok(!html.includes('" onerror="x'));
});

test('barre d’outils : choix du format, masquée à l’impression', () => {
  const html = receiptHtml(receipt(), '58');
  assert.match(html, /@media print\s*\{[^}]*\.toolbar\s*\{\s*display:\s*none/);
  assert.match(html, /data-format="58"[^>]*aria-pressed="true"/);
  assert.match(html, /data-format="80"[^>]*aria-pressed="false"/);
  assert.match(html, /data-action="print"/);
});

test('totaux d’une vente : sous-total et remise seulement s’il y en a une', () => {
  assert.deepEqual(saleSummary([line(), line({ total: 3000 })], 13000), [
    { label: 'Total', value: formatMoney(13000), strong: true },
  ]);
  assert.deepEqual(saleSummary([line(), line({ total: 3000 })], 12000), [
    { label: 'Sous-total', value: formatMoney(13000) },
    { label: 'Remise', value: `−${formatMoney(1000)}` },
    { label: 'Total', value: formatMoney(12000), strong: true },
  ]);
});
