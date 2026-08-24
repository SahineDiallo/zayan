'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { Loader2 } from 'lucide-react';
import { apiClient, ApiError } from '@/src/lib/apiClient';
import { extractErrorMessage } from '@/src/lib/errors';
import { inputClass, labelClass } from '@/src/lib/formStyles';
import { useUnits } from '@/src/hooks/useProductAttributes';
import CategoryPicker from '@/src/components/vendeur/CategoryPicker';
import DescriptionEditor from '@/src/components/vendeur/DescriptionEditor';
import ImageGallery from '@/src/components/vendeur/ImageGallery';
import VideoGallery from '@/src/components/vendeur/VideoGallery';
import VariantAttributeBuilder from '@/src/components/vendeur/VariantAttributeBuilder';
import Select from '@/src/components/ui/select';
import type { Product } from '@/src/lib/api';

const ModifierProduitPage = () => {
  const params = useParams<{ slug: string }>();
  const { units } = useUnits();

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
  const [priceStockSaving, setPriceStockSaving] = useState(false);

  const fetchProduct = async () => {
    try {
      const data = await apiClient.get<Product>(`/products/${params.slug}/`);
      setProduct(data);
      setName(data.name);
      setDescription(data.description);
      setIngredients(data.ingredients || '');
      setSku(data.sku || '');
      setCategory({ pkId: data.category.pkId, name: data.category.name });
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

  const handlePriceStockSave = async (variantId: string, priceValue: string, stockValue: string) => {
    setPriceStockSaving(true);
    setError(null);
    try {
      await apiClient.patch(`/variants/${variantId}/`, { price: priceValue, stock: stockValue });
      await fetchProduct();
    } catch (err) {
      setError(extractErrorMessage(err, 'Impossible de mettre à jour le prix/stock.'));
    } finally {
      setPriceStockSaving(false);
    }
  };

  if (loading) {
    return <p className="text-body text-sm py-10 text-center">Chargement...</p>;
  }

  if (notFound || !product) {
    return (
      <div className="text-center py-16">
        <p className="text-body mb-4">Produit introuvable.</p>
        <Link href="/vendeur/produits" className="text-primary font-semibold hover:underline">
          Retour à mes produits
        </Link>
      </div>
    );
  }

  const defaultVariant = product.product_type === 'SIMPLE' ? product.variants[0] : null;

  return (
    <div className="max-w-2xl">
      <div className="flex items-center justify-between gap-4 mb-6 flex-wrap">
        <h2 className="text-lg font-bold text-foreground">{product.name}</h2>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={togglePublish}
            disabled={statusSaving}
            className={`text-xs font-semibold px-3 py-1.5 rounded-[3px] border transition-colors disabled:opacity-60 ${
              product.is_active
                ? 'border-[#e0e0e0] text-body hover:border-discount hover:text-discount'
                : 'border-primary text-primary hover:bg-primary hover:text-white'
            }`}
          >
            {product.is_active ? 'Mettre en brouillon' : 'Publier'}
          </button>
          <Link href="/vendeur/produits" className="text-sm font-semibold text-body hover:text-foreground">
            Retour
          </Link>
        </div>
      </div>

      {error && (
        <p className="mb-4 text-sm text-discount bg-discount/10 border border-discount/30 rounded-[3px] px-3 py-2">
          {error}
        </p>
      )}

      <form onSubmit={handleSaveInfo} className="border border-[#e0e0e0] rounded-[5px] p-5 space-y-4 mb-6">
        <h3 className="text-sm font-bold text-foreground">Informations générales</h3>

        <div>
          <label className={labelClass} htmlFor="product-name">
            Nom du produit <span className="text-discount">*</span>
          </label>
          <input
            id="product-name"
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className={inputClass}
          />
        </div>

        <DescriptionEditor value={description} onChange={setDescription} />

        <div>
          <label className={labelClass} htmlFor="product-ingredients">
            Ingrédients <span className="text-body font-normal">(optionnel)</span>
          </label>
          <textarea
            id="product-ingredients"
            value={ingredients}
            onChange={(e) => setIngredients(e.target.value)}
            rows={3}
            className={`${inputClass} h-auto py-2 resize-none`}
          />
        </div>

        <div>
          <label className={labelClass} htmlFor="product-sku">
            Référence (SKU) <span className="text-body font-normal">(optionnel)</span>
          </label>
          <input
            id="product-sku"
            type="text"
            value={sku}
            onChange={(e) => setSku(e.target.value)}
            className={inputClass}
          />
        </div>

        <CategoryPicker value={category} onChange={setCategory} />

        <div>
          <label className={labelClass} htmlFor="product-unit">
            Unité
          </label>
          <Select id="product-unit" value={unitPkId} onChange={(e) => setUnitPkId(e.target.value)}>
            <option value="">Sélectionner...</option>
            {units.map((u) => (
              <option key={u.pkId} value={u.pkId}>{u.name}</option>
            ))}
          </Select>
        </div>

        {saved && (
          <p className="text-sm text-[#2a7a25] bg-[#e6f7e6] border border-[#2a7a25]/30 rounded-[3px] px-3 py-2">
            Modifications enregistrées.
          </p>
        )}

        <button
          type="submit"
          disabled={saving}
          className="bg-primary hover:bg-primary-dark transition-colors text-white text-sm font-semibold px-7 py-2.5 rounded-[5px] disabled:opacity-60"
        >
          {saving ? 'Enregistrement...' : 'Enregistrer'}
        </button>
      </form>

      <div className="border border-[#e0e0e0] rounded-[5px] p-5 mb-6">
        <h3 className="text-sm font-bold text-foreground mb-4">Photos</h3>
        <ImageGallery productId={product.pkId} images={product.images || []} onChange={fetchProduct} />
      </div>

      <div className="border border-[#e0e0e0] rounded-[5px] p-5 mb-6">
        <h3 className="text-sm font-bold text-foreground mb-4">Vidéos</h3>
        <VideoGallery productId={product.pkId} videos={product.videos || []} onChange={fetchProduct} />
      </div>

      <div className="border border-[#e0e0e0] rounded-[5px] p-5 mb-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-bold text-foreground">Variantes</h3>
          <label className="flex items-center gap-2 text-sm text-foreground cursor-pointer">
            <input
              type="checkbox"
              checked={product.product_type === 'VARIABLE'}
              onChange={toggleHasVariants}
              disabled={statusSaving}
              className="w-4 h-4 accent-black"
            />
            Ce produit a des variantes (couleur, taille...)
          </label>
        </div>

        {product.product_type === 'VARIABLE' ? (
          <VariantAttributeBuilder productSlug={product.slug} variants={product.variants} onChange={fetchProduct} />
        ) : defaultVariant ? (
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label className={labelClass} htmlFor="variant-price">
                Prix (FCFA)
              </label>
              <input
                id="variant-price"
                type="number"
                min="0"
                step="1"
                defaultValue={defaultVariant.price}
                onBlur={(e) =>
                  e.target.value !== String(defaultVariant.price) &&
                  handlePriceStockSave(defaultVariant.pkId, e.target.value, String(defaultVariant.stock))
                }
                className={`${inputClass} w-32`}
              />
            </div>
            <div>
              <label className={labelClass} htmlFor="variant-stock">
                Stock
              </label>
              <input
                id="variant-stock"
                type="number"
                min="0"
                step="1"
                defaultValue={defaultVariant.stock}
                onBlur={(e) =>
                  e.target.value !== String(defaultVariant.stock) &&
                  handlePriceStockSave(defaultVariant.pkId, String(defaultVariant.price), e.target.value)
                }
                className={`${inputClass} w-28`}
              />
            </div>
            {priceStockSaving && <Loader2 className="w-4 h-4 animate-spin text-body mb-2.5" />}
          </div>
        ) : (
          <p className="text-sm text-body">Aucune variante par défaut trouvée.</p>
        )}
      </div>
    </div>
  );
};

export default ModifierProduitPage;
