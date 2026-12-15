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

interface VariantAttributeBuilderProps {
  productSlug: string;
  variants: ProductVariant[];
  onChange: () => void;
}

interface AttributeSelection {
  attributePkId: string;
  attributeName: string;
  valueIds: string[];
}

const VariantAttributeBuilder = ({ productSlug, variants, onChange }: VariantAttributeBuilderProps) => {
  const { attributes, refresh: refreshAttributes } = useProductAttributes();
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
    setSelections((prev) => [...prev, { attributePkId, attributeName: attribute.name, valueIds: [] }]);
  };

  const createAttribute = async () => {
    const trimmed = newAttributeName.trim();
    if (!trimmed) return;
    setError(null);
    try {
      const attribute = await apiClient.post<{ pkId: string; name: string }>('/product-attributes/', {
        name: trimmed,
      });
      await refreshAttributes();
      setSelections((prev) => [...prev, { attributePkId: attribute.pkId, attributeName: attribute.name, valueIds: [] }]);
      setNewAttributeName('');
    } catch (err) {
      // Attributes are shared across every vendor, so "Couleur" (or any common
      // name) already existing is the normal case, not an error — fall back to
      // using the existing one instead of showing a confusing duplicate message.
      const fresh = await refreshAttributes();
      const existing = fresh?.find((a) => a.name.toLowerCase() === trimmed.toLowerCase());
      if (existing) {
        if (!selections.some((s) => s.attributePkId === existing.pkId)) {
          setSelections((prev) => [...prev, { attributePkId: existing.pkId, attributeName: existing.name, valueIds: [] }]);
        }
        setNewAttributeName('');
        return;
      }
      setError(extractErrorMessage(err, "Impossible de créer l'attribut."));
    }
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
    if (!value) return;
    setError(null);
    try {
      const created = await apiClient.post<{ pkId: string }>('/product-attribute-values/', {
        attribute_pkId: attributePkId,
        value,
      });
      await refreshAttributes();
      toggleValue(attributePkId, created.pkId);
      setNewValueByAttribute((prev) => ({ ...prev, [attributePkId]: '' }));
    } catch (err) {
      // Same reasoning as createAttribute: another vendor may have already
      // added this value (e.g. "Rouge" under "Couleur") — reuse it.
      const fresh = await refreshAttributes();
      const attribute = fresh?.find((a) => a.pkId === attributePkId);
      const existing = attribute?.values.find((v) => v.value.toLowerCase() === value.toLowerCase());
      if (existing) {
        toggleValue(attributePkId, existing.pkId);
        setNewValueByAttribute((prev) => ({ ...prev, [attributePkId]: '' }));
        return;
      }
      setError(extractErrorMessage(err, 'Impossible de créer cette valeur.'));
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

  const updateVariantField = async (variantId: string, field: 'price' | 'stock' | 'barcode', value: string) => {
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
      <label className={cockpitLabelClass}>Variantes (couleur, taille, contenance...)</label>
      {error && (
        <p className="mb-3 text-sm text-cockpit-error bg-cockpit-error-container border border-cockpit-error/30 rounded-lg px-3 py-2">
          {error}
        </p>
      )}

      <div className="border border-cockpit-outline-variant/40 rounded-xl p-4 mb-4">
        {selections.map((selection) => {
          const attribute = attributes.find((a) => a.pkId === selection.attributePkId);
          return (
            <div key={selection.attributePkId} className="mb-4 last:mb-0">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-semibold text-cockpit-on-surface">{selection.attributeName}</span>
                <button type="button" onClick={() => removeSelection(selection.attributePkId)} className="text-cockpit-on-surface-variant hover:text-cockpit-error">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="flex flex-wrap gap-2 mb-2">
                {(attribute?.values || []).map((value) => (
                  <button
                    key={value.pkId}
                    type="button"
                    onClick={() => toggleValue(selection.attributePkId, value.pkId)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-full border transition-colors ${
                      selection.valueIds.includes(value.pkId)
                        ? 'bg-cockpit-primary-container text-white border-cockpit-primary-container'
                        : 'border-cockpit-outline-variant/40 text-cockpit-on-surface-variant hover:border-cockpit-primary-container'
                    }`}
                  >
                    {value.value}
                  </button>
                ))}
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newValueByAttribute[selection.attributePkId] || ''}
                  onChange={(e) => setNewValueByAttribute((prev) => ({ ...prev, [selection.attributePkId]: e.target.value }))}
                  placeholder="Nouvelle valeur (ex: Rouge)"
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
            <option value="">+ Ajouter un attribut existant...</option>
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
            placeholder="Nouvel attribut (ex: Couleur)"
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
                    : 'Variante par défaut'}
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
              <input
                type="number"
                min="0"
                step="1"
                defaultValue={variant.price}
                onBlur={(e) => e.target.value !== String(variant.price) && updateVariantField(variant.pkId, 'price', e.target.value)}
                className={`${cockpitInputClass} w-28`}
                placeholder="Prix"
              />
              <input
                type="number"
                min="0"
                step="1"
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

export default VariantAttributeBuilder;
