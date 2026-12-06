// Étape 2 : ce que vend la boutique (spec D2 §3.2). De vraies cases à cocher,
// présentées en pastilles ; il en faut au moins une.
'use client';

import { Check } from 'lucide-react';
import { SELLS, type SellsKey } from '@/src/lib/onboarding/sells';

type Props = { sells: SellsKey[]; onChange: (sells: SellsKey[]) => void };

export default function StepSells({ sells, onChange }: Props) {
  const toggle = (key: SellsKey, checked: boolean) =>
    onChange(checked ? [...sells, key] : sells.filter((item) => item !== key));
  return (
    <div role="group" aria-label="Ce que vend votre boutique" className="flex flex-wrap gap-2.5">
      {SELLS.map((item) => {
        const checked = sells.includes(item.key);
        return (
          <label
            key={item.key}
            className="relative inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-cockpit-outline-variant/60 bg-cockpit-surface-lowest px-4 text-sm font-medium transition-colors hover:border-cockpit-primary-container has-[:checked]:border-cockpit-primary-container has-[:checked]:bg-cockpit-primary-container has-[:checked]:text-white has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-cockpit-primary-container"
          >
            <input
              type="checkbox"
              checked={checked}
              onChange={(event) => toggle(item.key, event.target.checked)}
              className="absolute inset-0 cursor-pointer appearance-none rounded-full opacity-0"
            />
            {checked && <Check aria-hidden className="h-4 w-4" />}
            {item.label}
          </label>
        );
      })}
    </div>
  );
}
