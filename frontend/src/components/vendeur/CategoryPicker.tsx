'use client';

// Choix de la catégorie d'un produit. La fenêtre propose les familles choisies
// par la boutique (Paramètres > Catégories de vos produits ; aucune : toutes),
// une recherche sur toutes les catégories, les catégories où la boutique a
// déjà des produits en raccourcis, et « Voir toutes les catégories ». Plein
// écran sur téléphone ; rouverte, elle s'ouvre dans la famille de la
// catégorie choisie. Le champ affiche « Famille › Catégorie ».

import { useRef, useState } from 'react';
import { ChevronRight, Search } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/src/components/ui/dialog';
import CategoryDrilldown from '@/src/components/CategoryDrilldown';
import { useCategories } from '@/src/hooks/useCategoryData';
import { useVendor } from '@/src/hooks/useVendor';
import { useVendorCategoriesTree } from '@/src/hooks/useVendorCategoriesTree';
import { cockpitInputClass, cockpitLabelClass } from '@/src/components/cockpit/Input';
import { Skeleton } from '@/src/components/ui/skeleton';
import {
  categoryTrail,
  familyOf,
  searchCategories,
  usedCategories,
  visibleFamilies,
} from '@/src/lib/produit/categoryPicker';

interface CategoryPickerProps {
  value: { pkId: string; name: string } | null;
  onChange: (category: { pkId: string; name: string }) => void;
}

const rowClass = (selected: boolean) =>
  `flex min-h-11 w-full items-center rounded-lg px-2 text-left text-sm transition-colors sm:min-h-9 ${
    selected
      ? 'bg-cockpit-primary-fixed/60 font-semibold text-cockpit-primary-container'
      : 'text-cockpit-on-surface hover:bg-cockpit-surface-container'
  }`;

const CategoryPicker = ({ value, onChange }: CategoryPickerProps) => {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const [query, setQuery] = useState('');
  const [showAll, setShowAll] = useState(false);
  const { availableCategories: tree, isLoading } = useCategories(null);
  const { vendor } = useVendor();
  const { availableCategories: vendorTree } = useVendorCategoriesTree(open ? vendor?.slug ?? null : null);

  const families = visibleFamilies(tree, vendor?.product_families ?? [], showAll);
  const filtered = families.length < tree.length;
  const results = searchCategories(tree, query);
  const used = usedCategories(vendorTree);
  const trail = value ? categoryTrail(tree, value.pkId) ?? value.name : null;
  const startFamily = value ? familyOf(families, value.pkId) : null;
  const canEditFamilies = Boolean(vendor?.my_permissions?.settings);

  const openPicker = () => {
    setQuery('');
    setShowAll(false);
    setOpen(true);
  };

  const choose = (category: { pkId: string; name: string }) => {
    onChange({ pkId: category.pkId, name: category.name });
    setOpen(false);
  };

  return (
    <div className="font-cockpit-body">
      <label htmlFor="category-picker" className={cockpitLabelClass}>
        Catégorie <span className="text-cockpit-error">*</span>
      </label>
      <button
        ref={trigger}
        id="category-picker"
        type="button"
        onClick={openPicker}
        aria-haspopup="dialog"
        className="flex min-h-9 w-full items-center justify-between gap-2 rounded-lg border border-cockpit-outline-variant/40 px-3.5 py-1.5 text-left text-sm transition-colors hover:border-cockpit-primary-container"
      >
        <span className={`truncate ${trail ? 'text-cockpit-on-surface' : 'text-cockpit-on-surface-variant'}`}>
          {trail ?? 'Choisir une catégorie…'}
        </span>
        <ChevronRight className="h-4 w-4 shrink-0 text-cockpit-on-surface-variant" />
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          // Écran tactile : pas de clavier ouvert d'office sur la recherche, il cacherait la liste.
          onOpenAutoFocus={(event) => {
            if (window.matchMedia('(pointer: coarse)').matches) {
              event.preventDefault();
              (event.currentTarget as HTMLElement | null)?.focus();
            }
          }}
          // La fenêtre n'a pas de DialogTrigger : le focus revient au champ à la fermeture.
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            trigger.current?.focus();
          }}
          className="flex flex-col gap-0 bg-cockpit-surface-lowest p-0 sm:max-h-[85vh] sm:max-w-xl max-sm:left-0 max-sm:top-0 max-sm:h-[100dvh] max-sm:max-w-none max-sm:translate-x-0 max-sm:translate-y-0 max-sm:rounded-none max-sm:border-0">
          <div className="border-b border-cockpit-outline-variant/30 px-5 pb-4 pt-5">
            <DialogTitle className="pr-8 font-cockpit-display text-lg font-semibold text-cockpit-on-surface">
              Choisir une catégorie
            </DialogTitle>
            <DialogDescription className="sr-only">
              Recherchez une catégorie ou parcourez les familles de votre boutique.
            </DialogDescription>
            <div className="relative mt-3">
              <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-cockpit-on-surface-variant" />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Rechercher : robe, collier, parfum…"
                aria-label="Rechercher une catégorie"
                enterKeyHint="search"
                className={`${cockpitInputClass} h-11 pl-9 text-base sm:h-10 sm:text-sm`}
              />
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
            {isLoading ? (
              <div className="space-y-2.5 py-1">
                {Array.from({ length: 6 }).map((_, i) => (
                  <Skeleton key={i} className="h-3.5 w-2/3" />
                ))}
              </div>
            ) : query.trim() ? (
              results.length > 0 ? (
                <ul aria-label="Résultats de la recherche" className="space-y-0.5">
                  {results.map(({ category, family }) => (
                    <li key={category.pkId}>
                      <button
                        type="button"
                        onClick={() => choose(category)}
                        className={`${rowClass(category.pkId === value?.pkId)} flex-col !items-start justify-center py-1.5`}
                      >
                        <span>{category.name}</span>
                        {family && <span className="text-xs font-normal text-cockpit-on-surface-variant">{family.name}</span>}
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="py-4 text-sm text-cockpit-on-surface-variant">
                  Aucune catégorie ne correspond à « {query.trim()} ».
                </p>
              )
            ) : (
              <>
                {used.length > 0 && (
                  <div className="mb-5">
                    <h3 className="mb-2 text-xs font-semibold text-cockpit-on-surface-variant">Déjà utilisées dans votre boutique</h3>
                    <ul className="flex flex-wrap gap-2">
                      {used.map((category) => (
                        <li key={category.pkId}>
                          <button
                            type="button"
                            onClick={() => choose(category)}
                            className={`min-h-9 rounded-full border px-3 text-sm transition-colors ${
                              category.pkId === value?.pkId
                                ? 'border-cockpit-primary-container bg-cockpit-primary-fixed/60 font-semibold text-cockpit-primary-container'
                                : 'border-cockpit-outline-variant/50 text-cockpit-on-surface hover:border-cockpit-primary-container'
                            }`}
                          >
                            {category.name}
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                <h3 className="mb-2 text-xs font-semibold text-cockpit-on-surface-variant">
                  {filtered ? 'Vos familles de produits' : 'Toutes les familles'}
                </h3>
                {/* Remontée à chaque ouverture et à chaque changement de liste : repart de la famille choisie. */}
                <CategoryDrilldown
                  key={`${open}-${showAll}`}
                  categories={families}
                  initialPath={startFamily ? [startFamily] : undefined}
                  emptyMessage="Aucune sous-catégorie ici."
                  renderItem={(category, { hasChildren, drillInto }) => (
                    <button
                      type="button"
                      onClick={hasChildren ? drillInto : () => choose(category)}
                      className={rowClass(category.pkId === value?.pkId)}
                    >
                      {category.name}
                    </button>
                  )}
                />
                {filtered && (
                  <button
                    type="button"
                    onClick={() => setShowAll(true)}
                    className="mt-4 min-h-11 text-sm font-semibold text-cockpit-primary-container hover:underline sm:min-h-9"
                  >
                    Voir toutes les catégories
                  </button>
                )}
              </>
            )}
          </div>

          {canEditFamilies && (
            <p className="border-t border-cockpit-outline-variant/30 px-5 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] text-xs text-cockpit-on-surface-variant">
              Les familles proposées ici se règlent dans{' '}
              <a
                href="/vendeur/parametres#familles-de-produits"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-cockpit-primary-container hover:underline"
              >
                Paramètres › Catégories de vos produits
              </a>
              .
            </p>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default CategoryPicker;
