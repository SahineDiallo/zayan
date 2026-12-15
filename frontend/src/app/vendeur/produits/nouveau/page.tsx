'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Barcode, Loader2, PackageCheck, Plus } from 'lucide-react';
import { useVendor } from '@/src/hooks/useVendor';
import { useUnits } from '@/src/hooks/useProductAttributes';
import { apiClient, ApiError } from '@/src/lib/apiClient';
import { extractErrorMessage } from '@/src/lib/errors';
import { cockpitInputClass, cockpitLabelClass, cockpitSelectClass } from '@/src/components/cockpit/Input';
import { CockpitButton } from '@/src/components/cockpit/Button';
import CategoryPicker from '@/src/components/vendeur/CategoryPicker';
import DescriptionEditor from '@/src/components/vendeur/DescriptionEditor';
import BarcodeScannerModal from '@/src/components/vendeur/BarcodeScannerModal';
import { normalizeBarcode } from '@/src/lib/barcode/scan';
import Select from '@/src/components/ui/select';
import type { Product, ProductVariant } from '@/src/lib/api';
import { vendorHref } from '@/src/lib/shopUrl';

const fmtFCFA = (n: number) => `${Math.round(n).toLocaleString('fr-FR')} FCFA`;

const NouveauProduitPage = () => {
  const router = useRouter();
  const { vendor } = useVendor();
  const { units } = useUnits();

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<{ pkId: string; name: string } | null>(null);
  const [unitPkId, setUnitPkId] = useState('');
  const [price, setPrice] = useState('');
  const [stock, setStock] = useState('0');
  const [barcode, setBarcode] = useState('');
  const [scanningBarcode, setScanningBarcode] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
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
  };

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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vendor) return;
    if (!category) {
      setError('Choisissez une catégorie pour ce produit.');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const product = await apiClient.post<Product>('/products/', {
        name,
        description,
        category_pkId: category.pkId,
        unit_pkId: unitPkId || undefined,
        vendor: vendor.id,
        stock: 0,
      });
      await apiClient.post('/variants/', {
        product_pkId: product.pkId,
        price,
        stock,
        barcode: barcode || undefined,
      });
      router.push(vendorHref(`/vendeur/produits/${product.slug}/modifier`));
    } catch (err) {
      setError(extractErrorMessage(err, "Une erreur est survenue lors de la création du produit."));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="font-cockpit-body">
      <div className="flex items-center justify-between gap-4 mb-6">
        <h1 className="font-cockpit-display text-2xl font-bold text-cockpit-on-surface">Nouveau produit</h1>
        <Link href={vendorHref('/vendeur/produits')} className="text-sm font-semibold text-cockpit-on-surface-variant hover:text-cockpit-on-surface">
          Annuler
        </Link>
      </div>

      <form onSubmit={handleSubmit} className="border border-cockpit-outline-variant/40 rounded-xl p-5 max-w-2xl space-y-4">
        {error && (
          <p className="text-sm text-cockpit-error bg-cockpit-error-container border border-cockpit-error/30 rounded-lg px-3 py-2">
            {error}
          </p>
        )}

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
              // A hardware scanner sends Enter after typing the code — inside
              // this <form> that would submit immediately with name/price
              // still empty. Swallow it here, and use it to trigger the
              // existing-product check immediately rather than waiting for
              // blur (a scanner never visibly focuses away from the field).
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); checkBarcode(e.currentTarget.value); } }}
              placeholder="Scanner ou laisser vide (généré automatiquement)"
              className={`${cockpitInputClass} pr-9`}
            />
            <button
              type="button"
              onClick={() => setScanningBarcode(true)}
              aria-label="Scanner le code-barres"
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-cockpit-on-surface-variant hover:text-cockpit-primary-container transition-colors"
            >
              <Barcode className="w-4 h-4" />
            </button>
          </div>
          {checkingBarcode && (
            <p className="mt-1 text-xs text-cockpit-on-surface-variant flex items-center gap-1.5">
              <Loader2 className="w-3 h-3 animate-spin" /> Vérification...
            </p>
          )}
          {!checkingBarcode && !existingMatch && (
            <p className="mt-1 text-xs text-cockpit-on-surface-variant">
              Scannez le produit maintenant — vous pourrez remplir le reste ensuite. Laissé vide, un code est généré automatiquement.
            </p>
          )}
        </div>

        {existingMatch ? (
          <div className="rounded-xl border border-cockpit-primary-container/40 bg-cockpit-primary-fixed/15 p-4 space-y-3">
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
                  {restocking ? 'Ajout...' : 'Ajouter au stock'}
                </CockpitButton>
              </div>
            )}

            <div className="flex items-center gap-3 pt-1">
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
                Ce n&apos;est pas le même produit — créer un nouveau
              </button>
            </div>
          </div>
        ) : (
          <>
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
                placeholder="Ex : Crème hydratante au karité"
                className={cockpitInputClass}
              />
            </div>

            <DescriptionEditor value={description} onChange={setDescription} />

            <CategoryPicker value={category} onChange={setCategory} />

            <div>
              <label className={cockpitLabelClass} htmlFor="product-unit">
                Unité
              </label>
              <Select id="product-unit" value={unitPkId} onChange={(e) => setUnitPkId(e.target.value)} className={cockpitSelectClass}>
                <option value="">Sélectionner...</option>
                {units.map((u) => (
                  <option key={u.pkId} value={u.pkId}>{u.name}</option>
                ))}
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={cockpitLabelClass} htmlFor="product-price">
                  Prix (FCFA) <span className="text-cockpit-error">*</span>
                </label>
                <input
                  id="product-price"
                  type="number"
                  min="0"
                  step="1"
                  required
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  className={cockpitInputClass}
                />
              </div>
              <div>
                <label className={cockpitLabelClass} htmlFor="product-stock">
                  Stock <span className="text-cockpit-error">*</span>
                </label>
                <input
                  id="product-stock"
                  type="number"
                  min="0"
                  step="1"
                  required
                  value={stock}
                  onChange={(e) => setStock(e.target.value)}
                  className={cockpitInputClass}
                />
              </div>
            </div>

            <p className="text-xs text-cockpit-on-surface-variant">
              Vous pourrez ajouter des photos et des variantes (couleur, taille...) une fois le produit créé.
            </p>

            <button
              type="submit"
              disabled={loading || !vendor}
              className="bg-cockpit-primary-container hover:bg-cockpit-primary transition-colors text-white text-sm font-semibold px-7 py-2.5 rounded-xl disabled:opacity-60"
            >
              {loading ? 'Création...' : 'Créer le produit'}
            </button>
          </>
        )}
      </form>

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
