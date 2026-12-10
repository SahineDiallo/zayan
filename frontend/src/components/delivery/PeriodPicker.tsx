'use client';

import { PERIODS, periodRange } from '@/src/lib/livreur/periods';

type Range = { start: string; end: string };

/** Période d'un relevé : raccourcis (aujourd'hui, 7 jours, mois) ou dates choisies. */
export function PeriodPicker({ start, end, onChange }: Range & { onChange: (r: Range) => void }) {
  const input = 'h-9 rounded-md border border-black/15 bg-white px-2 text-sm';
  return (
    <div className="flex flex-wrap items-center gap-2">
      {PERIODS.map((p) => {
        const r = periodRange(p.key);
        const on = r.start === start && r.end === end;
        return (
          <button key={p.key} type="button" aria-pressed={on} onClick={() => onChange(r)}
            className={`min-h-9 rounded-full px-3 text-sm font-medium ${on ? 'bg-gray-900 text-white' : 'border border-black/15 bg-white text-gray-700 hover:bg-gray-100'}`}>
            {p.label}
          </button>
        );
      })}
      <label className="flex items-center gap-1.5 text-sm text-gray-600">
        Du
        <input type="date" value={start} max={end} className={input}
          onChange={(e) => e.target.value && onChange({ start: e.target.value, end })} />
      </label>
      <label className="flex items-center gap-1.5 text-sm text-gray-600">
        au
        <input type="date" value={end} min={start} className={input}
          onChange={(e) => e.target.value && onChange({ start, end: e.target.value })} />
      </label>
    </div>
  );
}

export const francs = (n: string | number) => `${Math.round(Number(n)).toLocaleString('fr-FR')} F`;
