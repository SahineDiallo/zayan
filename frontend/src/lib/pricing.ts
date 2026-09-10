/**
 * A variant's `promo_price` is a discount only when it's actually lower than
 * the base price. Stale/misconfigured promo values (e.g. higher than the
 * price) must be ignored, not shown as a "promo".
 */
export function realPromo(
  price: number | string | null | undefined,
  promo: number | string | null | undefined,
): number | null {
  if (promo == null || price == null) return null;
  const p = Number(promo);
  const base = Number(price);
  return Number.isFinite(p) && p > 0 && p < base ? p : null;
}
