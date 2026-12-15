import { ChecksumException, FormatException, NotFoundException } from '@zxing/library';

// Une douchette USB ou Bluetooth se comporte comme un clavier, réglé par
// défaut en QWERTY. Sur un ordinateur en AZERTY (la règle au Sénégal), la
// touche « 1 » qu’elle envoie s’affiche « & », « 2 » devient « é », etc. :
// un EAN-13 arrive sous la forme « -&&&é"'(-è_çà ».
const AZERTY_DIGITS: Record<string, string> = {
  '&': '1', 'é': '2', '"': '3', "'": '4', '(': '5',
  '-': '6', 'è': '7', '_': '8', 'ç': '9', 'à': '0',
};
// Caractères qu’aucun code-barres ne contient : leur présence prouve que le
// code a été tapé en AZERTY. « - » seul ne prouve rien (codes internes).
const AZERTY_ONLY = /[&é"'(è_çà]/;

type KeyLike = Pick<KeyboardEvent, 'key' | 'code' | 'ctrlKey' | 'metaKey' | 'altKey'>;

/** Caractère d’un code-barres porté par cette touche, ou null.
 * Les chiffres se lisent sur la position de la touche (« Digit1 »), qui ne
 * dépend pas de la disposition du clavier ; le reste sur la touche lue. */
export function scanCharFromKey(e: KeyLike): string | null {
  if (e.ctrlKey || e.metaKey || e.altKey) return null;
  const digit = /^(?:Digit|Numpad)(\d)$/.exec(e.code);
  if (digit) return digit[1];
  return e.key.length === 1 ? e.key : null;
}

/** Remet en chiffres un code tapé à la douchette sur un clavier AZERTY.
 * Un code déjà correct (ou qui contient des lettres) n’est pas touché. */
export function normalizeBarcode(value: string): string {
  const code = value.trim();
  if (!AZERTY_ONLY.test(code)) return code;
  if (![...code].every((c) => /\d/.test(c) || c in AZERTY_DIGITS)) return code;
  return [...code].map((c) => AZERTY_DIGITS[c] ?? c).join('');
}

/** Erreurs que zxing renvoie à chaque image sans code lisible (aucun code,
 * code flou ou coupé) : il continue de chercher, ce n’est pas une panne. */
export function isStillSearching(err: unknown): boolean {
  return err instanceof NotFoundException || err instanceof ChecksumException || err instanceof FormatException;
}
