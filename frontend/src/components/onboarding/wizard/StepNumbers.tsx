// Étape 4 : les numéros de la boutique (spec D2 §3.2). Les deux restent
// obligatoires, au format sénégalais, comme aujourd'hui.
'use client';

import { useId } from 'react';
import { cockpitInputClass, cockpitLabelClass } from '@/src/components/cockpit/Input';

/** « +221 77 123 45 67 » → « 771234567 ». */
export function cleanPhone(value: string): string {
  return value.replace(/[\s.()-]/g, '').replace(/^(\+|00)221/, '');
}

export function isSenegalPhone(value: string): boolean {
  return /^(77|78|76|70|75|33|71)\d{7}$/.test(cleanPhone(value));
}

type Props = {
  whatsapp: string;
  wave: string;
  sameNumber: boolean;
  errors: { whatsapp?: string; wave?: string };
  onChange: (patch: { whatsapp?: string; wave?: string; sameNumber?: boolean }) => void;
};

function PhoneField({ id, label, hint, value, error, onChange }: {
  id: string; label: string; hint: string; value: string; error?: string; onChange: (value: string) => void;
}) {
  return (
    <div>
      <label htmlFor={id} className={cockpitLabelClass}>{label}</label>
      <input
        id={id}
        type="tel"
        inputMode="numeric"
        autoComplete="tel-national"
        placeholder="77 123 45 67"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={error ? true : undefined}
        aria-describedby={`${id}-help`}
        className={cockpitInputClass}
      />
      <p id={`${id}-help`} className={`mt-1.5 text-xs ${error ? 'text-cockpit-error' : 'text-cockpit-on-surface-variant'}`}>
        {error ?? hint}
      </p>
    </div>
  );
}

export default function StepNumbers({ whatsapp, wave, sameNumber, errors, onChange }: Props) {
  const id = useId();
  return (
    <div className="space-y-5">
      <PhoneField
        id={`${id}-whatsapp`}
        label="Numéro WhatsApp"
        hint="Vos clients vous écrivent sur ce numéro."
        value={whatsapp}
        error={errors.whatsapp}
        onChange={(value) => onChange({ whatsapp: value })}
      />
      <label className="flex cursor-pointer items-center gap-2.5 text-sm">
        <input
          type="checkbox"
          checked={sameNumber}
          onChange={(event) => onChange({ sameNumber: event.target.checked })}
          className="h-4 w-4 accent-cockpit-primary-container"
        />
        Même numéro pour les deux
      </label>
      {!sameNumber && (
        <PhoneField
          id={`${id}-wave`}
          label="Numéro Wave"
          hint="Les paiements Wave de vos clients arrivent sur ce numéro."
          value={wave}
          error={errors.wave}
          onChange={(value) => onChange({ wave: value })}
        />
      )}
      {sameNumber && errors.wave && <p className="text-xs text-cockpit-error">{errors.wave}</p>}
      <div className="rounded-xl border border-cockpit-primary-container/30 bg-cockpit-primary-container/5 px-4 py-3 text-sm text-cockpit-on-surface-variant">
        <p className="font-semibold text-cockpit-on-surface">30 jours de Dalincor offerts</p>
        <p className="mt-1">
          Aucun paiement à l’inscription. À la fin de l’essai, vous choisissez votre offre, ou vous restez sur Jànq-bi, gratuite.
        </p>
      </div>
    </div>
  );
}
