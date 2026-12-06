'use client';
// Code à 6 chiffres reçu par e-mail : un seul champ, clavier numérique,
// remplissage automatique du téléphone et collage du code entier (espaces retirés).

import { cockpitLabelClass } from '@/src/components/cockpit/Input';

export default function CodeInput({
  id,
  value,
  onChange,
  error,
  inputRef,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  error?: string | null;
  inputRef?: React.Ref<HTMLInputElement>;
}) {
  return (
    <div>
      <label htmlFor={id} className={cockpitLabelClass}>
        Code à 6 chiffres
      </label>
      <input
        ref={inputRef}
        id={id}
        name="code"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9]*"
        maxLength={6}
        required
        value={value}
        onChange={(event) => onChange(event.target.value.replace(/\D/g, '').slice(0, 6))}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-erreur` : undefined}
        className="h-14 w-full rounded-xl border border-cockpit-outline-variant/60 bg-cockpit-surface-lowest text-center font-cockpit-display text-2xl font-semibold tracking-[0.5em] text-cockpit-on-surface outline-none transition-colors focus:border-cockpit-primary-container focus:ring-[3px] focus:ring-cockpit-primary-container/25"
      />
      {error && (
        <p id={`${id}-erreur`} className="mt-1.5 text-xs text-cockpit-error">
          {error}
        </p>
      )}
    </div>
  );
}
