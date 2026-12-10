/** Périodes des relevés de livreurs (dates locales, bornes comprises). */

export type PeriodKey = 'today' | 'week' | 'month';
export type PayMode = 'NONE' | 'DAILY' | 'MONTHLY' | 'PER_DELIVERY';

export const PERIODS: { key: PeriodKey; label: string }[] = [
  { key: 'today', label: 'Aujourd’hui' },
  { key: 'week', label: '7 derniers jours' },
  { key: 'month', label: 'Ce mois-ci' },
];

const pad = (n: number) => String(n).padStart(2, '0');
export const isoDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export function periodRange(key: PeriodKey, today: Date = new Date()): { start: string; end: string } {
  const end = isoDate(today);
  if (key === 'today') return { start: end, end };
  if (key === 'week') return { start: isoDate(new Date(today.getFullYear(), today.getMonth(), today.getDate() - 6)), end };
  return { start: isoDate(new Date(today.getFullYear(), today.getMonth(), 1)), end };
}

const fr = (iso: string) => iso.split('-').reverse().join('/');

export function periodLabel(start: string, end: string): string {
  return start === end ? `le ${fr(start)}` : `du ${fr(start)} au ${fr(end)}`;
}

/** Montant proposé au moment de payer : pour la paie par jour, la boutique
 * peut corriger le nombre de jours ; sinon le reste dû. Jamais négatif. */
export function proposedPay(p: { mode: PayMode; rate: number; days: number; due: number; paid: number }): number {
  const due = p.mode === 'DAILY' ? p.rate * p.days : p.due;
  return Math.max(0, Math.round(due - p.paid));
}
