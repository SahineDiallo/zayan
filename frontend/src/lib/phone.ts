// Numéros de téléphone des boutiques. Ils sont enregistrés sans indicatif,
// sur 9 chiffres (771234567 : accounts/validators.py, senegal_phone_validator).

/** Chiffres du numéro au format international (221771234567), ou null. */
function internationalDigits(raw: string | null | undefined): string | null {
  const digits = (raw ?? '').replace(/\D/g, '');
  if (!digits) return null;
  if (digits.length === 9) return `221${digits}`;
  return digits.startsWith('00') ? digits.slice(2) : digits;
}

/** Numéro international avec « + » (+221771234567), pour un lien tel: ou schema.org. */
export function internationalPhone(raw: string | null | undefined): string | null {
  const digits = internationalDigits(raw);
  return digits ? `+${digits}` : null;
}

/** Numéro lisible : 77 123 45 67. */
export function displayPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length !== 9) return raw.trim();
  return `${digits.slice(0, 2)} ${digits.slice(2, 5)} ${digits.slice(5, 7)} ${digits.slice(7)}`;
}

/** Lien WhatsApp (wa.me exige l'indicatif du pays), avec un message déjà écrit si fourni. */
export function whatsappUrl(raw: string | null | undefined, message?: string): string | null {
  const digits = internationalDigits(raw);
  if (!digits) return null;
  return `https://wa.me/${digits}${message ? `?text=${encodeURIComponent(message)}` : ''}`;
}
