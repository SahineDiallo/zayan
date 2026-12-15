'use client';

import { useCallback, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Barcode, ChevronDown, ImageOff, Loader2, PackageCheck, Plus } from 'lucide-react';
import { useVendor } from '@/src/hooks/useVendor';
import { useUnits } from '@/src/hooks/useProductAttributes';
import { useHardwareScanner } from '@/src/hooks/useHardwareScanner';
import { apiClient, ApiError } from '@/src/lib/apiClient';
import { extractErrorMessage } from '@/src/lib/errors';
import { cockpitInputClass, cockpitLabelClass, cockpitSelectClass } from '@/src/components/cockpit/Input';
import { CockpitButton } from '@/src/components/cockpit/Button';
import CategoryPicker from '@/src/components/vendeur/CategoryPicker';
import DescriptionEditor from '@/src/components/vendeur/DescriptionEditor';
import BarcodeScannerModal from '@/src/components/vendeur/BarcodeScannerModal';
import NewProductPhotos, { type PendingPhoto } from '@/src/components/vendeur/NewProductPhotos';
import { normalizeBarcode } from '@/src/lib/barcode/scan';
import {
  firstInvalidField,
  serverFieldErrors,
  validateNewProduct,
  type FieldErrors,
  type NewProductField,
} from '@/src/lib/produit/creation';
import Select from '@/src/components/ui/select';
import type { Product, ProductVariant } from '@/src/lib/api';
import { vendorHref } from '@/src/lib/shopUrl';

const fmtFCFA = (n: number) => `${Math.round(n).toLocaleString('fr-FR')} FCFA`;

const FIELD_IDS: Record<NewProductField, string> = {
  name: 'product-name',
  price: 'product-price',
  stock: 'product-stock',
  category: 'product-category',
  barcode: 'product-barcode',
};

const sectionTitleClass = 'font-cockpit-display text-base font-bold text-cockpit-on-surface';

const FieldError = ({ field, errors }: { field: NewProductField; errors: FieldErrors }) =>
  errors[field] ? (
    <p id={`${FIELD_IDS[field]}-error`} className="mt-1 text-xs font-medium text-cockpit-error">
      {errors[field]}
    </p>
  ) : null;

const NouveauProduitPage = () => {
  const router = useRouter();
  const { vendor } = useVendor();
  const { units } = useUnits();
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  const [photos, setPhotos] = useState<PendingPhoto[]>([]);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<{ pkId: string; name: string } | null>(null);
  const [unitPkId, setUnitPkId] = useState('');
  const [price, setPrice] = useState('');
  const [stock, setStock] = useState('');
  const [barcode, setBarcode] = useState('');
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [scanningBarcode, setScanningBarcode] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);
  // Sans photo, la boutique montre une image par défaut : on le dit une
  // fois avant de créer, sans bloquer.
  const [confirmNoPhoto, setConfirmNoPhoto] = useState(false);
  const [checkingBarcode, setCheckingBarcode] = useState(false);
  // Set when a scanned/typed barcode already belongs to an existing product
  // — the same barcode is printed on every unit of that product (like a real
  // UPC/EAN), so a second scan means "I received another one of these," not
  // "create a second product with the same name." Showing this instead of
  // the create form is what prevents that duplicate.
  const [existingMatch, setExistingMatch] = useState<{ product: Product; variant: ProductVariant } | null>(null);
  const [restockQty, setRestockQty] = useState('1');
  const [restocking, setRestocking] = useState(false);
  const [restocked, setRestocked] = useState(false);

  const clearFieldError = (field: NewProductField) =>
    setFieldErrors((prev) => (prev[field] ? { ...prev, [field]: undefined } : prev));

  const checkBarcode = async (rawCode: string) => {
    const code = normalizeBarcode(rawCode);
    if (!code) {
      setExistingMatch(null);
      return;
    }
    setCheckingBarcode(true);
    try {
      const product = await apiClient.get<Product>(`/products/lookup_barcode/?barcode=${encodeURIComponent(code)}`);
      const variant = product.variants.find((v) => v.barcode?.toLowerCase() === code.toLowerCase()) ?? product.variants[0];
      setExistingMatch(variant ? { product, variant } : null);
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        setExistingMatch(null);
      }
    } finally {
      setCheckingBarcode(false);
    }
  };

  const handleBarcodeChange = (value: string) => {
    // Douchette sur clavier AZERTY : « &é"'… » redevient « 123… ».
    setBarcode(normalizeBarcode(value));
    setRestocked(false);
    clearFieldError('barcode');
  };

  // Douchette utilisée sans cliquer dans un champ : le code va dans
  // « Code-barres » et la page vérifie s'il existe déjà.
  const handleHardwareScan = useCallback((code: string) => {
    const active = document.activeElement as HTMLElement | null;
    if (active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA' || active.isContentEditable)) return;
    setOptionsOpen(true);
    handleBarcodeChange(code);
    void checkBarcode(code);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useHardwareScanner(handleHardwareScan, !existingMatch && !loading);

  const handleReceiveStock = async () => {
    if (!existingMatch) return;
    setRestocking(true);
    setError(null);
    try {
      await apiClient.post(`/variants/${existingMatch.variant.pkId}/receive_stock/`, { quantity: Number(restockQty) || 1 });
      setRestocked(true);
    } catch (err) {
      setError(extractErrorMessage(err, "Impossible d'ajouter ce stock."));
    } finally {
      setRestocking(false);
    }
  };

  const showFieldErrors = (errors: FieldErrors) => {
    setFieldErrors(errors);
    const first = firstInvalidField(errors);
    if (!first) return;
    if (first === 'barcode') setOptionsOpen(true);
    // Laisse React afficher les messages (et ouvrir les options) avant de défiler.
    requestAnimationFrame(() => {
      const el = document.getElementById(FIELD_IDS[first]);
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el?.focus({ preventScroll: true });
    });
  };

  const uploadPhotos = async (productId: string) => {
    let failed = 0;
    for (const [index, photo] of photos.entries()) {
      setProgress(`Envoi des photos (${index + 1}/${photos.length})…`);
      const formData = new FormData();
      formData.append('image', photo.file);
      formData.append('product_pkId', productId);
      formData.append('position', String(index));
      try {
        await apiClient.post('/product-images/', formData);
      } catch {
        failed += 1;
      }
    }
    return failed;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vendor || loading) return;
    setError(null);
    const errors = validateNewProduct({ name, price, stock, hasCategory: Boolean(category) });
    if (firstInvalidField(errors) || !category) {
      showFieldErrors(errors);
      return;
    }
    if (!photos.length && !confirmNoPhoto) {
      setConfirmNoPhoto(true);
      return;
    }
    setFieldErrors({});
    setLoading(true);
    setProgress('Création du produit…');
    try {
      // Produit, prix, stock et code-barres en un seul envoi : si quelque
      // chose est refusé, rien n'est créé et le vendeur peut corriger.
      const product = await apiClient.post<Product>('/products/', {
        name: name.trim(),
        description,
        category_pkId: category.pkId,
        unit_pkId: unitPkId || undefined,
        vendor: vendor.id,
        default_variant: { price, stock: Number(stock) || 0, barcode: barcode || null },
      });
      const failed = photos.length ? await uploadPhotos(product.pkId) : 0;
      const params = new URLSearchParams({ cree: '1' });
      if (failed) params.set('photos_echec', String(failed));
      router.push(vendorHref(`/vendeur/produits/${product.slug}/modifier?${params}`));
    } catch (err) {
      if (err instanceof ApiError && err.status === 400) {
        const { fields, rest } = serverFieldErrors(err.body);
        if (rest) setError(rest);
        if (firstInvalidField(fields)) showFieldErrors(fields);
        else if (!rest) setError(extractErrorMessage(err, 'Vérifiez les informations du produit.'));
      } else {
        setError(extractErrorMessage(err, 'Une erreur est survenue lors de la création du produit.'));
      }
      setLoading(false);
      setProgress(null);
    }
  };

  const invalid = (field: NewProductField) =>
    fieldErrors[field]
      ? { 'aria-invalid': true as const, 'aria-describedby': `${FIELD_IDS[field]}-error` }
      : {};
  const errorBorder = (field: NewProductField) => (fieldErrors[field] ? ' border-cockpit-error' : '');

  return (
    <div className="font-cockpit-body">
      <div className="flex items-center justify-between gap-4 mb-6">
        <h1 className="font-cockpit-display text-2xl font-bold text-cockpit-on-surface">Nouveau produit</h1>
        <Link href={vendorHref('/vendeur/produits')} className="text-sm font-semibold text-cockpit-on-surface-variant hover:text-cockpit-on-surface">
          Annuler
        </Link>
      </div>

      {existingMatch ? (
        <div className="max-w-2xl rounded-xl border border-cockpit-primary-container/40 bg-cockpit-primary-fixed/15 p-4 space-y-3">
          {error && (
            <p className="text-sm text-cockpit-error bg-cockpit-error-container border border-cockpit-error/30 rounded-lg px-3 py-2">
              {error}
            </p>
          )}
          <div className="flex items-start gap-3">
            <PackageCheck className="w-5 h-5 text-cockpit-primary-container shrink-0 mt-0.5" />
            <div className="min-w-0">
              <p className="text-sm font-semibold text-cockpit-on-surface">
                Ce code-barres correspond déjà à « {existingMatch.product.name} »
              </p>
              <p className="text-xs text-cockpit-on-surface-variant mt-0.5">
                {fmtFCFA(Number(existingMatch.variant.price))} · {existingMatch.variant.stock} en stock actuellement
              </p>
              {existingMatch.variant.is_active === false && (
                <p className="text-xs text-cockpit-warning mt-0.5">
                  Ce produit est actuellement désactivé (non visible en boutique).
                </p>
              )}
            </div>
          </div>

          {restocked ? (
            <p className="text-sm text-cockpit-success font-semibold">Stock mis à jour ✓</p>
          ) : (
            <div className="flex items-end gap-2">
              <div>
                <label className={cockpitLabelClass} htmlFor="restock-qty">Quantité reçue</label>
                <input
                  id="restock-qty" type="number" min="1" step="1" value={restockQty}
                  onChange={(e) => setRestockQty(e.target.value)}
                  className={`${cockpitInputClass} w-28`}
                />
              </div>
              <CockpitButton type="button" onClick={handleReceiveStock} disabled={restocking}>
                {restocking ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                {restocking ? 'Ajout…' : 'Ajouter au stock'}
              </CockpitButton>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Link
              href={vendorHref(`/vendeur/produits/${existingMatch.product.slug}/modifier`)}
              className="text-xs font-semibold text-cockpit-primary-container hover:underline"
            >
              Voir la fiche produit
            </Link>
            <button
              type="button"
              onClick={() => { setExistingMatch(null); setBarcode(''); setRestocked(false); }}
              className="text-xs font-semibold text-cockpit-on-surface-variant hover:text-cockpit-on-surface"
            >
              Ce n’est pas le même produit : en créer un nouveau
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="max-w-2xl space-y-8">
          {error && (
            <p role="alert" className="text-sm text-cockpit-error bg-cockpit-error-container border border-cockpit-error/30 rounded-lg px-3 py-2">
              {error}
            </p>
          )}

          <section aria-labelledby="titre-photos" className="space-y-3">
            <div>
              <h2 id="titre-photos" className={sectionTitleClass}>Photos</h2>
              <p className="text-xs text-cockpit-on-surface-variant mt-0.5">
                La première photo s’affiche dans la boutique. Les clients achètent ce qu’ils voient.
              </p>
            </div>
            <NewProductPhotos
              photos={photos}
              onChange={(next) => { setPhotos(next); setConfirmNoPhoto(false); }}
              inputRef={photoInputRef}
            />
          </section>

          <section aria-labelledby="titre-produit" className="space-y-4">
            <h2 id="titre-produit" className={sectionTitleClass}>Le produit</h2>
            <div>
              <label className={cockpitLabelClass} htmlFor="product-name">
                Nom du produit <span className="text-cockpit-error">*</span>
              </label>
              <input
                id="product-name"
                type="text"
                value={name}
                onChange={(e) => { setName(e.target.value); clearFieldError('name'); }}
                placeholder="Ex : Crème hydratante au karité"
                autoComplete="off"
                className={`${cockpitInputClass}${errorBorder('name')}`}
                {...invalid('name')}
              />
              <FieldError field="name" errors={fieldErrors} />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={cockpitLabelClass} htmlFor="product-price">
                  Prix de vente (FCFA) <span className="text-cockpit-error">*</span>
                </label>
                <input
                  id="product-price"
                  type="number"
                  inputMode="numeric"
                  min="1"
                  step="1"
                  value={price}
                  onChange={(e) => { setPrice(e.target.value); clearFieldError('price'); }}
                  placeholder="Ex : 2500"
                  className={`${cockpitInputClass}${errorBorder('price')}`}
                  {...invalid('price')}
                />
                <FieldError field="price" errors={fieldErrors} />
              </div>
              <div>
                <label className={cockpitLabelClass} htmlFor="product-stock">
                  Quantité en stock
                </label>
                <input
                  id="product-stock"
                  type="number"
                  inputMode="numeric"
                  min="0"
                  step="1"
                  value={stock}
                  onChange={(e) => { setStock(e.target.value); clearFieldError('stock'); }}
                  placeholder="0"
                  className={`${cockpitInputClass}${errorBorder('stock')}`}
                  {...invalid('stock')}
                />
                <FieldError field="stock" errors={fieldErrors} />
              </div>
            </div>

            <div id="product-category" tabIndex={-1} className="outline-none">
              <CategoryPicker value={category} onChange={(c) => { setCategory(c); clearFieldError('category'); }} />
              <FieldError field="category" errors={fieldErrors} />
            </div>

            <div>
              <DescriptionEditor
                value={description}
                onChange={setDescription}
                aiContext={{ name, category: category?.name }}
              />
              <p className="mt-1 text-xs text-cockpit-on-surface-variant">
                Facultative. Une fois le nom saisi, « Suggérer avec l’IA » peut en écrire une pour vous.
              </p>
            </div>
          </section>

          <section className="rounded-xl border border-cockpit-outline-variant/40">
            <button
              type="button"
              onClick={() => setOptionsOpen((v) => !v)}
              aria-expanded={optionsOpen}
              aria-controls="options-produit"
              className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left"
            >
              <span>
                <span className="block text-sm font-semibold text-cockpit-on-surface">Plus d’options</span>
                <span className="block text-xs text-cockpit-on-surface-variant">Unité de vente, code-barres</span>
              </span>
              <ChevronDown className={`h-4 w-4 shrink-0 text-cockpit-on-surface-variant transition-transform ${optionsOpen ? 'rotate-180' : ''}`} />
            </button>
            {optionsOpen && (
              <div id="options-produit" className="space-y-4 border-t border-cockpit-outline-variant/40 px-4 py-4">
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
                <div>
                  <label className={cockpitLabelClass} htmlFor="product-barcode">
                    Code-barres
                  </label>
                  <div className="relative max-w-xs">
                    <input
                      id="product-barcode"
                      type="text"
                      value={barcode}
                      onChange={(e) => handleBarcodeChange(e.target.value)}
                      onBlur={(e) => checkBarcode(e.target.value)}
                      // A hardware scanner sends Enter after typing the code —
                      // inside this <form> that would submit immediately.
                      // Swallow it here, and use it to trigger the
                      // existing-product check right away.
                      onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); checkBarcode(e.currentTarget.value); } }}
                      placeholder="Scanner ou saisir"
                      className={`${cockpitInputClass} pr-9${errorBorder('barcode')}`}
                      {...invalid('barcode')}
                    />
                    <button
                      type="button"
                      onClick={() => setScanningBarcode(true)}
                      aria-label="Scanner le code-barres avec l’appareil photo"
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-cockpit-on-surface-variant hover:text-cockpit-primary-container transition-colors"
                    >
                      <Barcode className="w-4 h-4" />
                    </button>
                  </div>
                  <FieldError field="barcode" errors={fieldErrors} />
                  {checkingBarcode ? (
                    <p className="mt-1 text-xs text-cockpit-on-surface-variant flex items-center gap-1.5">
                      <Loader2 className="w-3 h-3 animate-spin" /> Vérification…
                    </p>
                  ) : (
                    <p className="mt-1 text-xs text-cockpit-on-surface-variant">
                      Laissé vide, un code est créé pour vous. Un produit déjà enregistré est reconnu dès le scan.
                    </p>
                  )}
                </div>
              </div>
            )}
            <p className="px-4 pb-3 text-xs text-cockpit-on-surface-variant">
              Couleurs, tailles et vidéos s’ajoutent ensuite, sur la fiche du produit.
            </p>
          </section>

          {/* Sur téléphone, le bouton reste visible au-dessus de la barre de navigation. */}
          <div className="sticky bottom-16 z-10 -mx-4 border-t border-cockpit-outline-variant/40 bg-cockpit-surface/95 px-4 py-3 backdrop-blur md:static md:mx-0 md:border-0 md:bg-transparent md:px-0 md:py-0 md:backdrop-blur-none">
            {confirmNoPhoto && !loading && (
              <div role="status" className="mb-3 flex items-start gap-2 rounded-lg border border-cockpit-warning/40 bg-cockpit-warning/10 px-3 py-2 text-sm text-cockpit-on-surface">
                <ImageOff className="mt-0.5 h-4 w-4 shrink-0 text-cockpit-warning" />
                <div>
                  <p>Sans photo, la boutique affichera une image par défaut.</p>
                  <button
                    type="button"
                    onClick={() => photoInputRef.current?.click()}
                    className="mt-1 text-xs font-semibold text-cockpit-primary-container hover:underline"
                  >
                    Ajouter une photo
                  </button>
                </div>
              </div>
            )}
            <button
              type="submit"
              disabled={loading || !vendor}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-cockpit-primary-container px-7 py-3 text-sm font-semibold text-white transition-colors hover:bg-cockpit-primary disabled:opacity-60 md:w-auto"
            >
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              {loading ? progress : confirmNoPhoto ? 'Créer sans photo' : 'Créer le produit'}
            </button>
          </div>
        </form>
      )}

      {scanningBarcode && (
        <BarcodeScannerModal
          onDetected={(code) => { handleBarcodeChange(code); setScanningBarcode(false); checkBarcode(code); }}
          onClose={() => setScanningBarcode(false)}
        />
      )}
    </div>
  );
};

export default NouveauProduitPage;
