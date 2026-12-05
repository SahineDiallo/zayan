'use client';

// Bascule mensuel / annuel des tarifs. Les deux prix sont déjà dans le HTML :
// la bascule change data-billing et le CSS (globals.css) montre l'un ou
// l'autre. Sans JavaScript, les prix mensuels restent affichés.

import { useState, type ReactNode } from 'react';

type Billing = 'month' | 'year';

const OPTIONS: { value: Billing; label: string }[] = [
  { value: 'month', label: 'Mensuel' },
  { value: 'year', label: 'Annuel' },
];

export default function BillingToggle({ children }: { children: ReactNode }) {
  const [billing, setBilling] = useState<Billing>('month');
  return (
    <div data-billing={billing}>
      <div className="flex justify-center">
        <div role="group" aria-label="Période de facturation" className="inline-flex rounded-full bg-white p-1 ring-1 ring-neutral-200">
          {OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              aria-pressed={billing === option.value}
              onClick={() => setBilling(option.value)}
              className={`min-h-10 rounded-full px-5 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zayan ${
                billing === option.value ? 'bg-zayan-night text-white' : 'text-neutral-600 hover:text-neutral-950'
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>
      {children}
    </div>
  );
}
