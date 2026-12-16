'use client';

import { useRef, useState } from 'react';
import Image from 'next/image';
import { Barcode, Loader2, Plus, Trash2, Upload } from 'lucide-react';
import { apiClient } from '@/src/lib/apiClient';
import { extractErrorMessage } from '@/src/lib/errors';
import { cockpitInputClass, cockpitLabelClass, cockpitSelectClass } from '@/src/components/cockpit/Input';
import { useProductAttributes } from '@/src/hooks/useProductAttributes';
import Select from '@/src/components/ui/select';
import LocationPicker from '@/src/components/vendeur/LocationPicker';
import BarcodeScannerModal from '@/src/components/vendeur/BarcodeScannerModal';
import { normalizeBarcode } from '@/src/lib/barcode/scan';
import { hasRealImage } from '@/src/lib/utils';
import type { ProductVariant } from '@/src/lib/api';
import { useCategories } from '@/src/hooks/useCategoryData';
import { familyOf } from '@/src/lib/produit/categoryPicker';
import { suggestedOptions, valueChips } from '@/src/lib/produit/variantOptions';

interface VariantAttributeBuilderProps {
  productSlug: string;
  variants: ProductVariant[];
  onChange: () => void;
  /** Catégorie du produit : sa famille choisit les options suggérées (contenance, taille…). */
  categoryPkId?: string | null;
}

interface AttributeSelection {
  attributePkId: string;
  attributeName: string;
  valueIds: string[];
  /** Valeurs proposées d'office (« 30 ml », « 50 ml »…), créées au clic si elles n'existent pas. */
  suggestedValues: string[];
}

const VariantAttributeBuilder = ({ productSlug, variants, onChange, categoryPkId }: VariantAttributeBuilderProps) => {
  const { attributes, refresh: refreshAttributes } = useProductAttributes();
  const { availableCategories: tree } = useCategories(null);
  const family = categoryPkId
    ? tree.find((f) => f.pkId === categoryPkId) ?? familyOf(tree, categoryPkId)
    : null;
  const suggestions = suggestedOptions(family?.name);
  const [bulkPrice, setBulkPrice] = useState('');
  const [bulkStock, setBulkStock] = useState('');
  const [bulkSaving, setBulkSaving] = useState(false);
  const [selections, setSelections] = useState<AttributeSelection[]>([]);
  const [newAttributeName, setNewAttributeName] = useState('');
  const [newValueByAttribute, setNewValueByAttribute] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [savingVariantId, setSavingVariantId] = useState<string | null>(null);
  const [uploadingVariantId, setUploadingVariantId] = useState<string | null>(null);
  const [scanningVariantId, setScanningVariantId] = useState<string | null>(null);
  const fileInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const addExistingAttribute = (attributePkId: string) => {
    if (!attributePkId || selections.some((s) => s.attributePkId === attributePkId)) return;
    const attribute = attributes.find((a) => a.pkId === attributePkId);
    if (!attribute) return;
    setSelections((prev) => [...prev, { attributePkId, attributeName: attribute.name, valueIds: [], suggestedValues: [] }]);
  };

  /** L'option de ce nom (« Couleur »), créée si besoin. null : échec, message affiché. */
  const ensureAttribute = async (name: string): Promise<{ pkId: string; name: string } | null> => {
    const known = attributes.find((a) => a.name.toLowerCase() === name.toLowerCase());
    if (known) return known;
    try {
      const attribute = await apiClient.post<{ pkId: string; name: string }>('/product-attributes/', { name });
      await refreshAttributes();
      return attribute;
    } catch (err) {
      // Attributes are shared across every vendor, so "Couleur" (or any common
      // name) already existing is the normal case, not an error — fall back to
      // using the existing one instead of showing a confusing duplicate message.
      const fresh = await refreshAttributes();
      const existing = fresh?.find((a) => a.name.toLowerCase() === name.toLowerCase());
      if (existing) return existing;
      setError(extractErrorMessage(err, "Impossible de créer l'option."));
      return null;
    }
  };

  const selectAttribute = (attribute: { pkId: string; name: string }, suggestedValues: string[] = []) => {
    setSelections((prev) => prev.some((s) => s.attributePkId === attribute.pkId)
      ? prev
      : [...prev, { attributePkId: attribute.pkId, attributeName: attribute.name, valueIds: [], suggestedValues }]);
  };

  const createAttribute = async () => {
    const trimmed = newAttributeName.trim();
    if (!trimmed) return;
    setError(null);
    const attribute = await ensureAttribute(trimmed);
    if (!attribute) return;
    selectAttribute(attribute);
    setNewAttributeName('');
  };

  const addSuggestedOption = async (name: string, values: string[]) => {
    setError(null);
    const attribute = await ensureAttribute(name);
    if (attribute) selectAttribute(attribute, values);
  };

  const removeSelection = (attributePkId: string) => {
    setSelections((prev) => prev.filter((s) => s.attributePkId !== attributePkId));
  };

  const toggleValue = (attributePkId: string, valueId: string) => {
    setSelections((prev) =>
      prev.map((s) =>
        s.attributePkId === attributePkId
          ? { ...s, valueIds: s.valueIds.includes(valueId) ? s.valueIds.filter((v) => v !== valueId) : [...s.valueIds, valueId] }
          : s
      )
    );
  };

  const createValue = async (attributePkId: string) => {
    const value = (newValueByAttribute[attributePkId] || '').trim();
    if (await addValue(attributePkId, value)) {
      setNewValueByAttribute((prev) => ({ ...prev, [attributePkId]: '' }));
    }
  };

  /** Crée la valeur (ou reprend celle qui existe déjà) et la coche. */
  const addValue = async (attributePkId: string, value: string): Promise<boolean> => {
    if (!value) return false;
    setError(null);
    try {
      const created = await apiClient.post<{ pkId: string }>('/product-attribute-values/', {
        attribute_pkId: attributePkId,
        value,
      });
      await refreshAttributes();
      toggleValue(attributePkId, created.pkId);
      return true;
    } catch (err) {
      // Same reasoning as createAttribute: another vendor may have already
      // added this value (e.g. "Rouge" under "Couleur") — reuse it.
      const fresh = await refreshAttributes();
      const attribute = fresh?.find((a) => a.pkId === attributePkId);
      const existing = attribute?.values.find((v) => v.value.toLowerCase() === value.toLowerCase());
      if (existing) {
        toggleValue(attributePkId, existing.pkId);
        return true;
      }
      setError(extractErrorMessage(err, 'Impossible de créer cette valeur.'));
      return false;
    }
  };

  const canGenerate = selections.length > 0 && selections.every((s) => s.valueIds.length > 0);

  const handleGenerate = async () => {
    if (!canGenerate) return;
    setError(null);
    setGenerating(true);
    try {
      await apiClient.post(`/products/${productSlug}/generate_variants/`, {
        attribute_value_ids: selections.map((s) => s.valueIds),
      });
      setSelections([]);
      onChange();
    } catch (err) {
      setError(extractErrorMessage(err, 'Impossible de générer les variantes.'));
    } finally {
      setGenerating(false);
    }
  };

  const updateVariantField = async (
    variantId: string,
    field: 'price' | 'promo_price' | 'stock' | 'barcode',
    value: string | null,
  ) => {
    setSavingVariantId(variantId);
    setError(null);
    try {
      await apiClient.patch(`/variants/${variantId}/`, { [field]: value });
      onChange();
    } catch (err) {
      setError(extractErrorMessage(err, 'Impossible de mettre à jour la variante.'));
    } finally {
      setSavingVariantId(null);
    }
  };

  /** Même prix ou même stock pour toutes les variantes, en un envoi par variante. */
  const applyToAll = async (field: 'price' | 'stock', value: string) => {
    if (value === '' || Number(value) < 0) return;
    setBulkSaving(true);
    setError(null);
    try {
      await Promise.all(variants.map((v) => apiClient.patch(`/variants/${v.pkId}/`, { [field]: value })));
      if (field === 'price') setBulkPrice(''); else setBulkStock('');
      onChange();
    } catch (err) {
      setError(extractErrorMessage(err, 'Impossible de mettre à jour toutes les variantes.'));
      onChange();
    } finally {
      setBulkSaving(false);
    }
  };

  const handleScanned = (variantId: string, code: string) => {
    setScanningVariantId(null);
    updateVariantField(variantId, 'barcode', code);
  };

  const updateVariantLocation = async (variantId: string, locationPkId: string | null) => {
    setSavingVariantId(variantId);
    setError(null);
    try {
      await apiClient.patch(`/variants/${variantId}/`, { location_pkId: locationPkId });
      onChange();
    } catch (err) {
      setError(extractErrorMessage(err, "Impossible de mettre à jour l'emplacement."));
    } finally {
      setSavingVariantId(null);
    }
  };

  const uploadVariantImage = async (variantId: string, file: File | undefined) => {
    if (!file) return;
    setUploadingVariantId(variantId);
    setError(null);
    try {
      const formData = new FormData();
      formData.append('image_upload', file);
      await apiClient.patch(`/variants/${variantId}/`, formData);
      onChange();
    } catch (err) {
      setError(extractErrorMessage(err, "Une erreur est survenue lors de l'envoi de l'image."));
    } finally {
      setUploadingVariantId(null);
    }
  };

  const deleteVariant = async (variantId: string) => {
    setError(null);
    try {
      await apiClient.delete(`/variants/${variantId}/`);
      onChange();
    } catch (err) {
      setError(extractErrorMessage(err, 'Impossible de supprimer cette variante.'));
    }
  };

  return (
    <div className="font-cockpit-body">
      <label className={cockpitLabelClass}>Variantes (contenance, taille, couleur, modèle…)</label>
      <p className="mb-3 text-xs text-cockpit-on-surface-variant">
        Choisissez une ou plusieurs options, cochez leurs valeurs, puis générez les variantes. Chacune a son prix et son stock.
      </p>
      {error && (
        <p className="mb-3 text-sm text-cockpit-error bg-cockpit-error-container border border-cockpit-error/30 rounded-lg px-3 py-2">
          {error}
        </p>
      )}

      <div className="border border-cockpit-outline-variant/40 rounded-xl p-4 mb-4">
        {suggestions.some((o) => !selections.some((s) => s.attributeName.toLowerCase() === o.name.toLowerCase())) && (
          <div className="mb-4">
            <p className="mb-2 text-xs font-semibold text-cockpit-on-surface-variant">
              {family ? `Options courantes pour « ${family.name} »` : 'Options courantes'}
            </p>
            <div className="flex flex-wrap gap-2">
              {suggestions
                .filter((o) => !selections.some((s) => s.attributeName.toLowerCase() === o.name.toLowerCase()))
                .map((o) => (
                  <button
                    key={o.name}
                    type="button"
                    onClick={() => addSuggestedOption(o.name, o.values)}
                    className="inline-flex items-center gap-1 rounded-full border border-dashed border-cockpit-outline-variant/60 px-3 py-1.5 text-xs font-semibold text-cockpit-on-surface hover:border-cockpit-primary-container hover:text-cockpit-primary-container"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden />
                    {o.name}
                  </button>
                ))}
            </div>
          </div>
        )}
        {selections.map((selection) => {
          const attribute = attributes.find((a) => a.pkId === selection.attributePkId);
          const chips = valueChips(attribute?.values ?? [], selection.suggestedValues);
          return (
            <div key={selection.attributePkId} className="mb-4 last:mb-0">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-semibold text-cockpit-on-surface">{selection.attributeName}</span>
                <button type="button" onClick={() => removeSelection(selection.attributePkId)} aria-label={`Retirer l’option ${selection.attributeName}`} className="text-cockpit-on-surface-variant hover:text-cockpit-error">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="flex flex-wrap gap-2 mb-2">
                {chips.map((chip) => {
                  const selected = chip.pkId !== null && selection.valueIds.includes(chip.pkId);
                  return (
                    <button
                      key={chip.pkId ?? `nouveau-${chip.label}`}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => chip.pkId
                        ? toggleValue(selection.attributePkId, chip.pkId)
                        : addValue(selection.attributePkId, chip.label)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-full border transition-colors ${
                        selected
                          ? 'bg-cockpit-primary-container text-white border-cockpit-primary-container'
                          : 'border-cockpit-outline-variant/40 text-cockpit-on-surface-variant hover:border-cockpit-primary-container'
                      }`}
                    >
                      {chip.label}
                    </button>
                  );
                })}
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newValueByAttribute[selection.attributePkId] || ''}
                  onChange={(e) => setNewValueByAttribute((prev) => ({ ...prev, [selection.attributePkId]: e.target.value }))}
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); createValue(selection.attributePkId); } }}
                  placeholder="Autre valeur (ex : 75 ml, XL, Bordeaux)"
                  className={`${cockpitInputClass} flex-1`}
                />
                <button
                  type="button"
                  onClick={() => createValue(selection.attributePkId)}
                  className="shrink-0 px-3 h-9 text-xs font-semibold border border-cockpit-outline-variant/40 rounded-lg hover:border-cockpit-primary-container hover:text-cockpit-primary-container transition-colors"
                >
                  Ajouter
                </button>
              </div>
            </div>
          );
        })}

        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-cockpit-outline-variant/30 mt-2">
          <Select
            value=""
            onChange={(e) => addExistingAttribute(e.target.value)}
            wrapperClassName="w-auto"
            className="w-auto"
          >
            <option value="">+ Autre option existante…</option>
            {attributes
              .filter((a) => !selections.some((s) => s.attributePkId === a.pkId))
              .map((a) => (
                <option key={a.pkId} value={a.pkId}>{a.name}</option>
              ))}
          </Select>
          <span className="text-xs text-cockpit-on-surface-variant">ou</span>
          <input
            type="text"
            value={newAttributeName}
            onChange={(e) => setNewAttributeName(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); createAttribute(); } }}
            placeholder="Nouvelle option (ex : Modèle, Lot)"
            className={`${cockpitInputClass} w-auto`}
          />
          <button
            type="button"
            onClick={createAttribute}
            className="shrink-0 px-3 h-9 text-xs font-semibold border border-cockpit-outline-variant/40 rounded-lg hover:border-cockpit-primary-container hover:text-cockpit-primary-container transition-colors flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            Créer
          </button>
        </div>

        {selections.length > 0 && (
          <button
            type="button"
            onClick={handleGenerate}
            disabled={!canGenerate || generating}
            className="mt-4 bg-cockpit-primary-container hover:bg-cockpit-primary transition-colors text-white text-sm font-semibold px-5 py-2.5 rounded-xl disabled:opacity-60 flex items-center gap-2"
          >
            {generating && <Loader2 className="w-4 h-4 animate-spin" />}
            Générer les variantes
          </button>
        )}
      </div>

      {variants.length > 1 && (
        <div className="mb-3 flex flex-wrap items-end gap-x-6 gap-y-3 rounded-xl bg-cockpit-surface-low px-4 py-3">
          <BulkField
            label="Même prix pour toutes"
            value={bulkPrice}
            onChange={setBulkPrice}
            onApply={() => applyToAll('price', bulkPrice)}
            disabled={bulkSaving}
          />
          <BulkField
            label="Même stock pour toutes"
            value={bulkStock}
            onChange={setBulkStock}
            onApply={() => applyToAll('stock', bulkStock)}
            disabled={bulkSaving}
          />
          {bulkSaving && <Loader2 className="mb-2 h-4 w-4 animate-spin text-cockpit-on-surface-variant" aria-label="Enregistrement" />}
        </div>
      )}
      {variants.length > 0 && (
        <div className="border border-cockpit-outline-variant/40 rounded-xl divide-y divide-cockpit-outline-variant/20">
          {variants.map((variant) => (
            <div key={variant.pkId} className="flex flex-wrap items-center gap-3 p-3">
              <button
                type="button"
                onClick={() => fileInputRefs.current[variant.pkId]?.click()}
                aria-label="Changer la photo de la variante"
                className="relative shrink-0 w-11 h-11 rounded-lg border border-cockpit-outline-variant/40 overflow-hidden bg-cockpit-surface-low hover:border-cockpit-primary-container transition-colors flex items-center justify-center"
              >
                {uploadingVariantId === variant.pkId ? (
                  <Loader2 className="w-4 h-4 animate-spin text-cockpit-on-surface-variant" />
                ) : hasRealImage(variant.image) ? (
                  <Image src={variant.image} alt="" fill sizes="44px" className="object-cover" />
                ) : (
                  <Upload className="w-4 h-4 text-cockpit-on-surface-variant" />
                )}
              </button>
              <input
                ref={(el) => { fileInputRefs.current[variant.pkId] = el; }}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => uploadVariantImage(variant.pkId, e.target.files?.[0])}
              />
              <div className="flex-1 min-w-[140px]">
                <p className="text-sm font-medium text-cockpit-on-surface">
                  {variant.attribute_values && variant.attribute_values.length > 0
                    ? variant.attribute_values.map((v) => v.value).join(' / ')
                    : variants.length > 1 ? 'Version sans option' : 'Variante par défaut'}
                </p>
                <p className="text-xs text-cockpit-on-surface-variant">{variant.sku}</p>
              </div>
              <div className="relative w-36">
                <input
                  type="text"
                  defaultValue={variant.barcode ?? ''}
                  // Douchette sur clavier AZERTY : « &é"'… » redevient « 123… ».
                  onInput={(e) => { e.currentTarget.value = normalizeBarcode(e.currentTarget.value); }}
                  onBlur={(e) => e.target.value !== (variant.barcode ?? '') && updateVariantField(variant.pkId, 'barcode', e.target.value)}
                  // A USB/laser barcode scanner types the code then sends
                  // Enter, like a keyboard — Enter alone doesn't blur the
                  // field, so without this the scanned value would just sit
                  // there unsaved until the vendor clicked away themselves.
                  onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
                  className={`${cockpitInputClass} pr-8`}
                  placeholder="Code-barres"
                />
                <button
                  type="button"
                  onClick={() => setScanningVariantId(variant.pkId)}
                  aria-label="Scanner le code-barres"
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1 text-cockpit-on-surface-variant hover:text-cockpit-primary-container transition-colors"
                >
                  <Barcode className="w-4 h-4" />
                </button>
              </div>
              <div className="w-28">
                <input
                  // Remonté quand le prix change ailleurs (« Même prix pour toutes »).
                  key={`prix-${variant.price}`}
                  type="number"
                  min="0"
                  step="1"
                  defaultValue={Number(variant.price) > 0 ? variant.price : ''}
                  onBlur={(e) => e.target.value !== '' && e.target.value !== String(variant.price) && updateVariantField(variant.pkId, 'price', e.target.value)}
                  aria-label="Prix"
                  aria-invalid={Number(variant.price) <= 0}
                  className={`${cockpitInputClass} w-full ${Number(variant.price) <= 0 ? 'border-cockpit-error' : ''}`}
                  placeholder="Prix"
                />
                {Number(variant.price) <= 0 && <p className="mt-1 text-[11px] font-semibold text-cockpit-error">Prix à saisir</p>}
              </div>
              <input
                key={`promo-${variant.promo_price ?? ''}`}
                type="number"
                min="0"
                step="1"
                defaultValue={variant.promo_price ?? ''}
                onBlur={(e) => e.target.value !== String(variant.promo_price ?? '') && updateVariantField(variant.pkId, 'promo_price', e.target.value === '' ? null : e.target.value)}
                aria-label="Prix promo (facultatif)"
                className={`${cockpitInputClass} w-28`}
                placeholder="Prix promo"
              />
              <input
                key={`stock-${variant.stock}`}
                type="number"
                min="0"
                step="1"
                aria-label="Stock"
                defaultValue={variant.stock}
                onBlur={(e) => e.target.value !== String(variant.stock) && updateVariantField(variant.pkId, 'stock', e.target.value)}
                className={`${cockpitInputClass} w-24`}
                placeholder="Stock"
              />
              <LocationPicker
                value={variant.location?.pkId ?? null}
                onChange={(locationPkId) => updateVariantLocation(variant.pkId, locationPkId)}
                wrapperClassName="w-40"
                className={cockpitSelectClass}
              />
              {savingVariantId === variant.pkId && <Loader2 className="w-4 h-4 animate-spin text-cockpit-on-surface-variant" />}
              <button type="button" onClick={() => deleteVariant(variant.pkId)} aria-label="Supprimer la variante" className="text-cockpit-on-surface-variant hover:text-cockpit-error">
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      )}

      {scanningVariantId && (
        <BarcodeScannerModal
          onDetected={(code) => handleScanned(scanningVariantId, code)}
          onClose={() => setScanningVariantId(null)}
        />
      )}
    </div>
  );
};

function BulkField({ label, value, onChange, onApply, disabled }: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  onApply: () => void;
  disabled: boolean;
}) {
  return (
    <div>
      <label className="mb-1 block text-xs font-semibold text-cockpit-on-surface-variant">{label}</label>
      <div className="flex gap-2">
        <input
          type="number"
          min="0"
          step="1"
          inputMode="numeric"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); onApply(); } }}
          className={`${cockpitInputClass} w-28`}
        />
        <button
          type="button"
          onClick={onApply}
          disabled={disabled || value === ''}
          className="shrink-0 rounded-lg border border-cockpit-outline-variant/40 px-3 h-9 text-xs font-semibold hover:border-cockpit-primary-container hover:text-cockpit-primary-container disabled:opacity-50"
        >
          Appliquer
        </button>
      </div>
    </div>
  );
}

export default VariantAttributeBuilder;
