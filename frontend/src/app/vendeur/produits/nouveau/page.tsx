'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Barcode } from 'lucide-react';
import { useVendor } from '@/src/hooks/useVendor';
import { useUnits } from '@/src/hooks/useProductAttributes';
import { apiClient } from '@/src/lib/apiClient';
import { extractErrorMessage } from '@/src/lib/errors';
import { cockpitInputClass, cockpitLabelClass, cockpitSelectClass } from '@/src/components/cockpit/Input';
import CategoryPicker from '@/src/components/vendeur/CategoryPicker';
import DescriptionEditor from '@/src/components/vendeur/DescriptionEditor';
import BarcodeScannerModal from '@/src/components/vendeur/BarcodeScannerModal';
import Select from '@/src/components/ui/select';
import type { Product } from '@/src/lib/api';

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
      router.push(`/vendeur/produits/${product.slug}/modifier`);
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
        <Link href="/vendeur/produits" className="text-sm font-semibold text-cockpit-on-surface-variant hover:text-cockpit-on-surface">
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
              onChange={(e) => setBarcode(e.target.value)}
              // A hardware scanner sends Enter after typing the code — inside
              // this <form> that would submit immediately with name/price
              // still empty. Swallow it here; the real submit stays on the
              // button at the bottom.
              onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault(); }}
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
          <p className="mt-1 text-xs text-cockpit-on-surface-variant">
            Scannez le produit maintenant — vous pourrez remplir le reste ensuite. Laissé vide, un code est généré automatiquement.
          </p>
        </div>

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
      </form>

      {scanningBarcode && (
        <BarcodeScannerModal
          onDetected={(code) => { setBarcode(code); setScanningBarcode(false); }}
          onClose={() => setScanningBarcode(false)}
        />
      )}
    </div>
  );
};

export default NouveauProduitPage;
