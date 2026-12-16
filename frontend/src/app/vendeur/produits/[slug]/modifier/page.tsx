'use client';

import { useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { Barcode, Check, CircleCheck, Loader2, X } from 'lucide-react';
import { apiClient, ApiError } from '@/src/lib/apiClient';
import { extractErrorMessage } from '@/src/lib/errors';
import { cockpitInputClass, cockpitLabelClass, cockpitSelectClass } from '@/src/components/cockpit/Input';
import { useUnits } from '@/src/hooks/useProductAttributes';
import CategoryPicker from '@/src/components/vendeur/CategoryPicker';
import DescriptionEditor from '@/src/components/vendeur/DescriptionEditor';
import ImageGallery from '@/src/components/vendeur/ImageGallery';
import VideoGallery from '@/src/components/vendeur/VideoGallery';
import VariantAttributeBuilder from '@/src/components/vendeur/VariantAttributeBuilder';
import BarcodeScannerModal from '@/src/components/vendeur/BarcodeScannerModal';
import { normalizeBarcode } from '@/src/lib/barcode/scan';
import LocationPicker from '@/src/components/vendeur/LocationPicker';
import Select from '@/src/components/ui/select';
import { Skeleton, SkeletonFormField } from '@/src/components/ui/skeleton';
import { productChecklist } from '@/src/lib/produit/creation';
import type { Product } from '@/src/lib/api';
import { vendorHref } from '@/src/lib/shopUrl';

const ModifierProduitSkeleton = () => (
  <div className="max-w-2xl">
    <Skeleton className="h-6 w-56 mb-6" />
    <div className="border border-cockpit-outline-variant/40 rounded-xl p-5 space-y-1">
      <SkeletonFormField />
      <SkeletonFormField wide />
      <div className="grid grid-cols-2 gap-4">
        <SkeletonFormField />
        <SkeletonFormField />
      </div>
      <Skeleton className="h-3.5 w-24 mb-1.5 mt-4" />
      <div className="flex gap-3 mb-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="w-20 h-20 rounded-xl" />
        ))}
      </div>
      <Skeleton className="h-3.5 w-32 mb-1.5" />
      <div className="space-y-2">
        {Array.from({ length: 2 }).map((_, i) => (
          <Skeleton key={i} className="h-10 w-full" />
        ))}
      </div>
    </div>
  </div>
);

const ModifierProduitPage = () => {
  const params = useParams<{ slug: string }>();
  const searchParams = useSearchParams();
  const { units } = useUnits();
  // Arrivée depuis « Nouveau produit » : ?cree=1, et ?photos_echec=N si des
  // photos n'ont pas pu partir.
  const [showCreated, setShowCreated] = useState(searchParams.get('cree') === '1');
  const failedPhotos = Number(searchParams.get('photos_echec')) || 0;

  const [product, setProduct] = useState<Product | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [ingredients, setIngredients] = useState('');
  const [sku, setSku] = useState('');
  const [category, setCategory] = useState<{ pkId: string; name: string } | null>(null);
  const [unitPkId, setUnitPkId] = useState('');

  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [statusSaving, setStatusSaving] = useState(false);
  // Prix, stock, code-barres et emplacement s'enregistrent en quittant le champ.
  const [autoSave, setAutoSave] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [scanningBarcode, setScanningBarcode] = useState(false);

  const fetchProduct = async () => {
    try {
      const data = await apiClient.get<Product>(`/products/${params.slug}/`);
      setProduct(data);
      setName(data.name);
      setDescription(data.description);
      setIngredients(data.ingredients || '');
      setSku(data.sku || '');
      setCategory(data.category ? { pkId: data.category.pkId, name: data.category.name } : null);
      setUnitPkId(data.unit?.pkId || '');
    } catch (err) {
      if (err instanceof ApiError && (err.status === 404 || err.status === 403)) {
        setNotFound(true);
      } else {
        setError(extractErrorMessage(err, 'Impossible de charger ce produit.'));
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProduct();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.slug]);

  const handleSaveInfo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!product || !category) return;
    setError(null);
    setSaved(false);
    setSaving(true);
    try {
      await apiClient.patch<Product>(`/products/${product.slug}/`, {
        name,
        description,
        ingredients,
        sku,
        category_pkId: category.pkId,
        unit_pkId: unitPkId || null,
      });
      setSaved(true);
      await fetchProduct();
    } catch (err) {
      setError(extractErrorMessage(err, "Une erreur est survenue lors de l'enregistrement."));
    } finally {
      setSaving(false);
    }
  };

  const togglePublish = async () => {
    if (!product) return;
    setStatusSaving(true);
    setError(null);
    try {
      await apiClient.patch(`/products/${product.slug}/`, { is_active: !product.is_active });
      await fetchProduct();
    } catch (err) {
      setError(extractErrorMessage(err, 'Impossible de changer le statut.'));
    } finally {
      setStatusSaving(false);
    }
  };

  const toggleHasVariants = async () => {
    if (!product) return;
    setStatusSaving(true);
    setError(null);
    try {
      const nextType = product.product_type === 'VARIABLE' ? 'SIMPLE' : 'VARIABLE';
      await apiClient.patch(`/products/${product.slug}/`, { product_type: nextType });
      await fetchProduct();
    } catch (err) {
      setError(extractErrorMessage(err, 'Impossible de changer le type de produit.'));
    } finally {
      setStatusSaving(false);
    }
  };

  const patchVariant = async (
    variantId: string,
    fields: Record<string, string | number | null>,
    failure = 'Impossible de mettre à jour le prix ou le stock.',
  ) => {
    setAutoSave('saving');
    setError(null);
    try {
      await apiClient.patch(`/variants/${variantId}/`, fields);
      await fetchProduct();
      setAutoSave('saved');
    } catch (err) {
      setError(extractErrorMessage(err, failure));
      setAutoSave('idle');
      // Le champ reprend la valeur enregistrée.
      await fetchProduct();
    }
  };

  const handleLocationSave = (variantId: string, locationPkId: string | null) =>
    patchVariant(variantId, { location_pkId: locationPkId }, "Impossible de mettre à jour l'emplacement.");

  if (loading) {
    return <ModifierProduitSkeleton />;
  }

  if (notFound || !product) {
    return (
      <div className="text-center py-16">
        <p className="text-cockpit-on-surface-variant mb-4">Produit introuvable.</p>
        <Link href={vendorHref('/vendeur/produits')} className="text-cockpit-primary-container font-semibold hover:underline">
          Retour à mes produits
        </Link>
      </div>
    );
  }

  const defaultVariant = product.product_type === 'SIMPLE' ? product.variants[0] : null;
  const checklist = productChecklist(product);
  const sectionClass = 'border border-cockpit-outline-variant/40 rounded-xl p-5 mb-6 scroll-mt-36';
  const sectionTitleClass = 'text-sm font-bold text-cockpit-on-surface';

  return (
    <div className="max-w-2xl font-cockpit-body">
      {/* Sticky on mobile only: this row scrolls away like any normal page
          header once the form is long (photos/variants sections below), and
          Publier/Retour would otherwise only be reachable by scrolling all
          the way back to the top. top-16 clears the vendeur layout's own
          sticky top nav (h-16) so the two stack cleanly instead of
          overlapping. Desktop doesn't need this — the page title isn't the
          only way back on a wide screen with the sidebar nav always visible. */}
      <div className="sticky top-16 z-20 -mx-4 md:static md:mx-0 flex items-center justify-between gap-4 mb-6 flex-wrap bg-cockpit-surface px-4 py-3 md:p-0 md:bg-transparent border-b border-cockpit-outline-variant/30 md:border-0">
        <h1 className="font-cockpit-display text-2xl font-bold text-cockpit-on-surface">{product.name}</h1>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={togglePublish}
            disabled={statusSaving}
            className={`text-xs font-semibold px-3 py-1.5 rounded-lg border transition-colors disabled:opacity-60 ${
              product.is_active
                ? 'border-cockpit-outline-variant/40 text-cockpit-on-surface-variant hover:border-cockpit-error hover:text-cockpit-error'
                : 'border-cockpit-primary-container text-cockpit-primary-container hover:bg-cockpit-primary-container hover:text-cockpit-on-primary'
            }`}
          >
            {product.is_active ? 'Mettre en brouillon' : 'Publier'}
          </button>
          <Link href={vendorHref('/vendeur/produits')} className="text-sm font-semibold text-cockpit-on-surface-variant hover:text-cockpit-on-surface">
            Retour
          </Link>
        </div>
      </div>

      {showCreated && (
        <div role="status" className="mb-4 flex items-start gap-3 rounded-xl border border-cockpit-success/30 bg-cockpit-success-container px-4 py-3">
          <CircleCheck className="mt-0.5 h-5 w-5 shrink-0 text-cockpit-success" />
          <div className="min-w-0 flex-1 text-sm text-cockpit-on-surface">
            <p className="font-semibold">Produit créé</p>
            <p className="text-cockpit-on-surface-variant">
              {product.is_active
                ? 'Il est visible dans votre boutique. Vous pouvez le compléter ici.'
                : 'Il est en brouillon : publiez-le quand il est prêt.'}
            </p>
            {failedPhotos > 0 && (
              <p className="mt-1 text-cockpit-error">
                {failedPhotos === 1
                  ? 'Une photo n’a pas pu être envoyée : ajoutez-la dans « Photos ».'
                  : `${failedPhotos} photos n’ont pas pu être envoyées : ajoutez-les dans « Photos ».`}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => setShowCreated(false)}
            aria-label="Fermer"
            className="p-1 text-cockpit-on-surface-variant hover:text-cockpit-on-surface"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {checklist.length > 0 && (
        <div className="mb-6 rounded-xl border border-cockpit-warning/40 bg-cockpit-warning/10 px-4 py-3">
          <p className="text-sm font-semibold text-cockpit-on-surface">À compléter pour aider vos clients</p>
          <ul className="mt-1.5 space-y-1">
            {checklist.map((item) => (
              <li key={item.key}>
                <a href={`#${item.anchor}`} className="text-sm font-medium text-cockpit-primary-container hover:underline">
                  {item.label}
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}

      {error && (
        <p role="alert" className="mb-4 text-sm text-cockpit-error bg-cockpit-error-container border border-cockpit-error/30 rounded-lg px-3 py-2">
          {error}
        </p>
      )}

      <form id="informations" onSubmit={handleSaveInfo} className={`${sectionClass} space-y-4`}>
        <h2 className={sectionTitleClass}>Informations</h2>

        <div>
          <label className={cockpitLabelClass} htmlFor="product-name">
            Nom du produit <span className="text-cockpit-error">*</span>
          </label>
          <input
            id="product-name"
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className={cockpitInputClass}
          />
        </div>

        <CategoryPicker value={category} onChange={setCategory} />

        <DescriptionEditor
          value={description}
          onChange={setDescription}
          aiContext={{ name, category: category?.name }}
        />

        <div>
          <label className={cockpitLabelClass} htmlFor="product-ingredients">
            Ingrédients ou composition <span className="text-cockpit-on-surface-variant font-normal">(facultatif)</span>
          </label>
          <textarea
            id="product-ingredients"
            value={ingredients}
            onChange={(e) => setIngredients(e.target.value)}
            rows={3}
            className={`${cockpitInputClass} h-auto py-2 resize-none`}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className={cockpitLabelClass} htmlFor="product-sku">
              Référence interne <span className="text-cockpit-on-surface-variant font-normal">(facultatif)</span>
            </label>
            <input
              id="product-sku"
              type="text"
              value={sku}
              onChange={(e) => setSku(e.target.value)}
              className={cockpitInputClass}
            />
          </div>
          <div>
            <label className={cockpitLabelClass} htmlFor="product-unit">
              Unité de vente
            </label>
            <Select id="product-unit" value={unitPkId} onChange={(e) => setUnitPkId(e.target.value)} className={cockpitSelectClass}>
              <option value="">Aucune</option>
              {units.map((u) => (
                <option key={u.pkId} value={u.pkId}>{u.name}</option>
              ))}
            </Select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={saving || !category}
            className="bg-cockpit-primary-container hover:bg-cockpit-primary transition-colors text-white text-sm font-semibold px-7 py-2.5 rounded-xl disabled:opacity-60"
          >
            {saving ? 'Enregistrement…' : 'Enregistrer'}
          </button>
          {saved && (
            <p role="status" className="flex items-center gap-1 text-sm font-medium text-cockpit-success">
              <Check className="h-4 w-4" /> Modifications enregistrées
            </p>
          )}
        </div>
      </form>

      {defaultVariant && (
        <section id="prix-stock" aria-labelledby="titre-prix-stock" className={sectionClass}>
          <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 id="titre-prix-stock" className={sectionTitleClass}>Prix et stock</h2>
              <p className="text-xs text-cockpit-on-surface-variant">S’enregistre dès que vous quittez un champ.</p>
            </div>
            <p role="status" aria-live="polite" className="flex items-center gap-1 text-xs font-medium text-cockpit-on-surface-variant">
              {autoSave === 'saving' && (<><Loader2 className="h-3.5 w-3.5 animate-spin" /> Enregistrement…</>)}
              {autoSave === 'saved' && (<span className="flex items-center gap-1 text-cockpit-success"><Check className="h-3.5 w-3.5" /> Enregistré</span>)}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div>
              <label className={cockpitLabelClass} htmlFor="variant-price">
                Prix de vente (FCFA)
              </label>
              <input
                key={`price-${defaultVariant.price}`}
                id="variant-price"
                type="number"
                inputMode="numeric"
                min="1"
                step="1"
                defaultValue={defaultVariant.price}
                onBlur={(e) => {
                  const raw = e.target.value.trim();
                  if (raw === String(defaultVariant.price)) return;
                  if (!raw || Number(raw) <= 0) {
                    setError('Le prix doit être supérieur à 0.');
                    e.target.value = String(defaultVariant.price);
                    return;
                  }
                  patchVariant(defaultVariant.pkId, { price: raw });
                }}
                className={cockpitInputClass}
              />
            </div>
            <div>
              <label className={cockpitLabelClass} htmlFor="variant-promo">
                Prix promo <span className="font-normal text-cockpit-on-surface-variant">(facultatif)</span>
              </label>
              <input
                key={`promo-${defaultVariant.promo_price ?? ''}`}
                id="variant-promo"
                type="number"
                inputMode="numeric"
                min="0"
                step="1"
                placeholder="Aucun"
                defaultValue={defaultVariant.promo_price ?? ''}
                onBlur={(e) => {
                  const raw = e.target.value.trim();
                  if (raw === String(defaultVariant.promo_price ?? '')) return;
                  patchVariant(defaultVariant.pkId, { promo_price: raw === '' ? null : raw });
                }}
                className={cockpitInputClass}
              />
            </div>
            <div>
              <label className={cockpitLabelClass} htmlFor="variant-stock">
                Quantité en stock
              </label>
              <input
                key={`stock-${defaultVariant.stock}`}
                id="variant-stock"
                type="number"
                inputMode="numeric"
                min="0"
                step="1"
                defaultValue={defaultVariant.stock}
                onBlur={(e) =>
                  e.target.value !== String(defaultVariant.stock) &&
                  patchVariant(defaultVariant.pkId, { stock: e.target.value })
                }
                className={cockpitInputClass}
              />
            </div>
            <div>
              <label className={cockpitLabelClass} htmlFor="variant-barcode">
                Code-barres
              </label>
              <div className="relative">
                <input
                  key={`barcode-${defaultVariant.barcode ?? ''}`}
                  id="variant-barcode"
                  type="text"
                  defaultValue={defaultVariant.barcode ?? ''}
                  // Douchette sur clavier AZERTY : « &é"'… » redevient « 123… ».
                  onInput={(e) => { e.currentTarget.value = normalizeBarcode(e.currentTarget.value); }}
                  onBlur={(e) =>
                    e.target.value !== (defaultVariant.barcode ?? '') &&
                    patchVariant(defaultVariant.pkId, { barcode: e.target.value })
                  }
                  onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
                  className={`${cockpitInputClass} pr-8`}
                  placeholder="Scanner ou saisir"
                />
                <button
                  type="button"
                  onClick={() => setScanningBarcode(true)}
                  aria-label="Scanner le code-barres avec l’appareil photo"
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1 text-cockpit-on-surface-variant hover:text-cockpit-primary-container transition-colors"
                >
                  <Barcode className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div>
              <label className={cockpitLabelClass} htmlFor="variant-location">
                Emplacement
              </label>
              <LocationPicker
                id="variant-location"
                value={defaultVariant.location?.pkId ?? null}
                onChange={(locationPkId) => handleLocationSave(defaultVariant.pkId, locationPkId)}
                className={cockpitSelectClass}
              />
            </div>
          </div>
        </section>
      )}

      <section id="photos" aria-labelledby="titre-photos" className={sectionClass}>
        <h2 id="titre-photos" className={`${sectionTitleClass} mb-1`}>Photos</h2>
        <p className="mb-4 text-xs text-cockpit-on-surface-variant">La première photo s’affiche dans la boutique.</p>
        <ImageGallery productId={product.pkId} images={product.images || []} onChange={fetchProduct} />
      </section>

      <section id="variantes" aria-labelledby="titre-variantes" className={sectionClass}>
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <h2 id="titre-variantes" className={sectionTitleClass}>Variantes</h2>
          <label className="flex items-center gap-2 text-sm text-cockpit-on-surface cursor-pointer">
            <input
              type="checkbox"
              checked={product.product_type === 'VARIABLE'}
              onChange={toggleHasVariants}
              disabled={statusSaving}
              className="w-4 h-4 accent-cockpit-primary-container"
            />
            Ce produit existe en plusieurs versions (contenance, taille, couleur, modèle…)
          </label>
        </div>

        {product.product_type === 'VARIABLE' ? (
          <VariantAttributeBuilder productSlug={product.slug} variants={product.variants} onChange={fetchProduct} categoryPkId={category?.pkId ?? null} />
        ) : defaultVariant ? (
          <p className="text-sm text-cockpit-on-surface-variant">
            Une seule version pour l’instant : son prix et son stock sont dans « Prix et stock ».
          </p>
        ) : (
          <p className="text-sm text-cockpit-on-surface-variant">Aucun prix enregistré pour ce produit.</p>
        )}
      </section>

      <section id="videos" aria-labelledby="titre-videos" className={sectionClass}>
        <h2 id="titre-videos" className={`${sectionTitleClass} mb-4`}>Vidéos</h2>
        <VideoGallery productId={product.pkId} videos={product.videos || []} onChange={fetchProduct} />
      </section>

      {scanningBarcode && defaultVariant && (
        <BarcodeScannerModal
          onDetected={(code) => {
            setScanningBarcode(false);
            patchVariant(defaultVariant.pkId, { barcode: code });
          }}
          onClose={() => setScanningBarcode(false)}
        />
      )}
    </div>
  );
};

export default ModifierProduitPage;
