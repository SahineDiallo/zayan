// Étape 1 : le nom de la boutique et l'adresse de son site (spec D2 §3.2).
// L'adresse se calcule depuis le nom ; le serveur dit si elle est libre,
// 400 ms après la dernière frappe, et la réponse est lue aux lecteurs d'écran.
'use client';

import { useEffect, useId, useState, type ReactNode } from 'react';
import useSWR from 'swr';
import { Check, Loader2 } from 'lucide-react';
import { apiClient } from '@/src/lib/apiClient';
import { cockpitInputClass, cockpitLabelClass } from '@/src/components/cockpit/Input';
import { isValidShopSubdomain, shopHostLabel } from '@/src/lib/shopUrl';

export const NAME_MIN = 2;
export const NAME_MAX = 80;
const SLUG_MAX = 50;

export type SlugCheck = { slug: string; available: boolean; suggestion: string | null; name_available: boolean };

/** Disponibilité de l'adresse et du nom, demandée 400 ms après la dernière frappe. */
export function useSlugCheck(name: string, slug: string) {
  const [asked, setAsked] = useState({ name, slug });
  useEffect(() => {
    const timer = setTimeout(() => setAsked({ name, slug }), 400);
    return () => clearTimeout(timer);
  }, [name, slug]);
  const ready = asked.name.length >= NAME_MIN && isValidShopSubdomain(asked.slug);
  const { data, error, isLoading, mutate } = useSWR<SlugCheck>(
    ready ? ['slug-check', asked.slug, asked.name] : null,
    () => apiClient.get<SlugCheck>(`/vendors/slug-check/?slug=${encodeURIComponent(asked.slug)}&name=${encodeURIComponent(asked.name)}`),
    // Un échec s'affiche avec « Réessayer » plutôt que des essais en silence.
    { revalidateOnFocus: false, shouldRetryOnError: false },
  );
  const pending = asked.name !== name || asked.slug !== slug || isLoading;
  return {
    check: pending || data?.slug !== slug ? null : data,
    pending: pending && ready,
    failed: ready && !pending && Boolean(error),
    retry: () => void mutate(),
  };
}

type Props = {
  name: string;
  slug: string;
  slugEdited: boolean;
  check: SlugCheck | null;
  pending: boolean;
  /** La vérification a échoué (réseau, session) : un message et « Réessayer ». */
  failed: boolean;
  onRetry: () => void;
  serverError: string | null;
  onChange: (patch: { name?: string; slug?: string; slugEdited?: boolean }) => void;
};

export default function StepName({ name, slug, slugEdited, check, pending, failed, onRetry, serverError, onChange }: Props) {
  const id = useId();
  const trimmed = name.trim();
  const slugValid = isValidShopSubdomain(slug);
  const nameError =
    serverError ?? (check && !check.name_available ? 'Ce nom de boutique est déjà utilisé. Choisissez-en un autre.' : null);

  let status: ReactNode = null;
  if (trimmed.length >= NAME_MIN) {
    if (!slugValid) {
      status = <span className="text-cockpit-error">Cette adresse n’est pas possible : choisissez-en une autre.</span>;
    } else if (failed) {
      status = (
        <span className="text-cockpit-error">
          Vérification impossible. Vérifiez votre connexion.{' '}
          <button
            type="button"
            onClick={onRetry}
            className="rounded font-semibold underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cockpit-primary-container"
          >
            Réessayer
          </button>
        </span>
      );
    } else if (pending || !check) {
      status = (
        <span className="inline-flex items-center gap-1.5 text-cockpit-on-surface-variant">
          <Loader2 aria-hidden className="h-3.5 w-3.5 motion-safe:animate-spin" /> Vérification de l’adresse…
        </span>
      );
    } else if (check.available) {
      status = (
        <span className="inline-flex items-center gap-1.5 font-medium text-[#1f7a4d]">
          <Check aria-hidden className="h-4 w-4" /> Adresse disponible
        </span>
      );
    } else {
      status = (
        <span className="text-cockpit-error">
          Adresse déjà prise. Proposition : <strong className="font-semibold">{check.suggestion}</strong>
        </span>
      );
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <label htmlFor={`${id}-name`} className={cockpitLabelClass}>
          Nom de la boutique
        </label>
        <input
          id={`${id}-name`}
          type="text"
          autoComplete="organization"
          maxLength={NAME_MAX}
          value={name}
          onChange={(event) => onChange({ name: event.target.value })}
          aria-invalid={nameError ? true : undefined}
          aria-describedby={nameError ? `${id}-name-error` : `${id}-name-hint`}
          className={cockpitInputClass}
        />
        {nameError ? (
          <p id={`${id}-name-error`} className="mt-1.5 text-xs text-cockpit-error">
            {nameError}
          </p>
        ) : (
          <p id={`${id}-name-hint`} className="mt-1.5 text-xs text-cockpit-on-surface-variant">
            De {NAME_MIN} à {NAME_MAX} caractères. Vos clients le verront en haut de votre site.
          </p>
        )}
      </div>

      <div className="rounded-xl border border-cockpit-outline-variant/40 bg-cockpit-surface-lowest px-4 py-3.5">
        <p className="text-xs font-semibold text-cockpit-on-surface-variant">Adresse de votre site</p>
        {slugEdited ? (
          <div className="mt-2">
            <label htmlFor={`${id}-slug`} className="sr-only">
              Adresse du site
            </label>
            <div className="flex items-center gap-1.5">
              <input
                id={`${id}-slug`}
                type="text"
                inputMode="url"
                autoCapitalize="none"
                spellCheck={false}
                maxLength={SLUG_MAX}
                value={slug}
                onChange={(event) =>
                  onChange({ slug: event.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, SLUG_MAX) })
                }
                aria-describedby={`${id}-status ${id}-slug-hint`}
                className={`${cockpitInputClass} min-w-0 flex-1`}
              />
              <span className="shrink-0 text-sm text-cockpit-on-surface-variant">{shopHostLabel('')}</span>
            </div>
            <p id={`${id}-slug-hint`} className="mt-1.5 text-xs text-cockpit-on-surface-variant">
              Lettres minuscules, chiffres et tirets, {SLUG_MAX} caractères au plus.
            </p>
          </div>
        ) : (
          <p className="mt-1 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <span className="break-all text-sm font-semibold">{shopHostLabel(slug)}</span>
            <button
              type="button"
              onClick={() => onChange({ slug, slugEdited: true })}
              className="rounded text-xs font-semibold text-cockpit-primary-container underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cockpit-primary-container"
            >
              Modifier l’adresse
            </button>
          </p>
        )}
        <p id={`${id}-status`} aria-live="polite" className="mt-2 min-h-5 text-xs">
          {status}
        </p>
        {check && !check.available && check.suggestion && (
          <button
            type="button"
            onClick={() => onChange({ slug: check.suggestion ?? slug, slugEdited: true })}
            className="mt-1 rounded text-xs font-semibold text-cockpit-primary-container underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cockpit-primary-container"
          >
            Utiliser {check.suggestion}
          </button>
        )}
      </div>
    </div>
  );
}
