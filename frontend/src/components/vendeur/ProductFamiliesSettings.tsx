'use client';

// Paramètres > Catégories de vos produits : les familles proposées quand la
// boutique ajoute un produit (CategoryPicker). Aucune cochée : toutes. À
// l'inscription, elles sont précochées d'après ce que la boutique vend.

import { useState } from 'react';
import { Check } from 'lucide-react';
import { useCategories } from '@/src/hooks/useCategoryData';
import { useVendor } from '@/src/hooks/useVendor';
import { apiClient } from '@/src/lib/apiClient';
import { extractErrorMessage } from '@/src/lib/errors';
import { Skeleton } from '@/src/components/ui/skeleton';

/** Sous-catégories citées en exemple sous chaque famille. */
const EXAMPLES = 4;

export default function ProductFamiliesSettings() {
  const { vendor, refresh } = useVendor();
  const { availableCategories: families, isLoading } = useCategories(null);
  // null : pas encore modifié, on montre le réglage enregistré.
  const [draft, setDraft] = useState<string[] | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!vendor) return null;
  const chosen = draft ?? vendor.product_families ?? [];

  const toggle = (pkId: string) => {
    setSaved(false);
    setDraft(chosen.includes(pkId) ? chosen.filter((id) => id !== pkId) : [...chosen, pkId]);
  };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setSaved(false);
    setSaving(true);
    try {
      await apiClient.patch(`/vendors/${vendor.slug}/`, { product_families: chosen });
      await refresh();
      setDraft(null);
      setSaved(true);
    } catch (err) {
      setError(extractErrorMessage(err, "Les familles n'ont pas pu être enregistrées."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      id="familles-de-produits"
      onSubmit={save}
      className="scroll-mt-24 rounded-xl border border-cockpit-outline-variant/40 p-5"
    >
      <h2 className="mb-1 font-cockpit-display text-lg font-bold text-cockpit-on-surface">Catégories de vos produits</h2>
      <p className="mb-4 text-sm text-cockpit-on-surface-variant">
        Cochez les familles que vous vendez : seules celles-ci vous seront proposées quand vous ajoutez un produit.
        Aucune cochée : toutes les familles sont proposées.
      </p>

      {error && (
        <p className="mb-4 rounded-lg border border-cockpit-error/30 bg-cockpit-error-container px-3 py-2 text-sm text-cockpit-error">{error}</p>
      )}
      {saved && (
        <p className="mb-4 rounded-lg border border-cockpit-success/30 bg-cockpit-success/10 px-3 py-2 text-sm text-cockpit-success">
          Familles enregistrées.
        </p>
      )}

      {isLoading ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-16 w-full rounded-lg" />
          ))}
        </div>
      ) : (
        <fieldset>
          <legend className="sr-only">Familles de produits proposées</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            {families.map((family) => {
              const checked = chosen.includes(family.pkId);
              const examples = (family.children ?? []).slice(0, EXAMPLES).map((c) => c.name);
              return (
                <label
                  key={family.pkId}
                  className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-cockpit-primary-container ${
                    checked
                      ? 'border-cockpit-primary-container bg-cockpit-primary-fixed/40'
                      : 'border-cockpit-outline-variant/40 hover:border-cockpit-primary-container/60'
                  }`}
                >
                  <input type="checkbox" checked={checked} onChange={() => toggle(family.pkId)} className="sr-only" />
                  <span
                    aria-hidden
                    className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded border ${
                      checked ? 'border-cockpit-primary-container bg-cockpit-primary-container text-white' : 'border-cockpit-outline-variant'
                    }`}
                  >
                    {checked && <Check className="h-3.5 w-3.5" />}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-cockpit-on-surface">{family.name}</span>
                    {examples.length > 0 && (
                      <span className="block truncate text-xs text-cockpit-on-surface-variant">
                        {examples.join(', ')}
                        {(family.children?.length ?? 0) > EXAMPLES ? '…' : ''}
                      </span>
                    )}
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={saving || draft === null}
          className="rounded-xl bg-cockpit-primary-container px-7 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-cockpit-primary disabled:opacity-60"
        >
          {saving ? 'Enregistrement…' : 'Enregistrer'}
        </button>
        <span className="text-xs text-cockpit-on-surface-variant">
          {chosen.length === 0
            ? 'Toutes les familles sont proposées.'
            : `${chosen.length} famille${chosen.length > 1 ? 's' : ''} proposée${chosen.length > 1 ? 's' : ''}.`}
        </span>
      </div>
    </form>
  );
}
