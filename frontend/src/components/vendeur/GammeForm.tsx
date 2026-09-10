'use client';

import { useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { ImageIcon, Loader2 } from 'lucide-react';
import { useVendor } from '@/src/hooks/useVendor';
import type { VendorGamme } from '@/src/hooks/useGammes';
import FeaturedProductsPicker from '@/src/components/vendeur/FeaturedProductsPicker';
import { apiClient } from '@/src/lib/apiClient';
import { extractErrorMessage } from '@/src/lib/errors';
import { inputClass, labelClass } from '@/src/lib/formStyles';

const num = (v: string | null | undefined) => (v == null || v === '' ? '' : String(v));

const GammeForm = ({ existing }: { existing?: VendorGamme }) => {
  const router = useRouter();
  const { vendor } = useVendor();

  const [name, setName] = useState(existing?.name ?? '');
  const [description, setDescription] = useState(existing?.description ?? '');
  const [productIds, setProductIds] = useState<string[]>((existing?.products ?? []).map((p) => p.pkId));
  const [price, setPrice] = useState(num(existing?.price));
  const [promoPrice, setPromoPrice] = useState(num(existing?.promo_price));
  const [showOnBoutique, setShowOnBoutique] = useState(existing?.show_on_boutique ?? true);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const preview = useMemo(
    () => (imageFile ? URL.createObjectURL(imageFile) : existing?.image ?? null),
    [imageFile, existing?.image],
  );

  if (!vendor) return null;

  const valid =
    name.trim().length >= 2 &&
    productIds.length >= 2 &&
    Number(price) > 0 &&
    (promoPrice === '' || Number(promoPrice) < Number(price));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const fd = new FormData();
      fd.append('name', name.trim());
      fd.append('description', description.trim());
      fd.append('price', String(price));
      if (promoPrice !== '') fd.append('promo_price', String(promoPrice));
      fd.append('show_on_boutique', showOnBoutique ? 'true' : 'false');
      productIds.forEach((id) => fd.append('product_ids', id));
      if (imageFile) fd.append('image', imageFile);

      if (existing) {
        await apiClient.patch(`/gammes/${existing.slug}/`, fd);
      } else {
        await apiClient.post('/gammes/', fd);
      }
      router.push('/vendeur/gammes');
    } catch (err) {
      setError(extractErrorMessage(err, 'Impossible d’enregistrer la gamme.'));
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="max-w-2xl space-y-5">
      <div>
        <h1 className="text-xl font-bold text-foreground">{existing ? 'Modifier la gamme' : 'Nouvelle gamme'}</h1>
        <p className="mt-1 text-sm text-body">Combinez plusieurs de vos produits en un coffret à prix dédié.</p>
      </div>

      {error && <p className="rounded-md bg-discount/10 px-3 py-2 text-sm text-discount">{error}</p>}

      <div>
        <label htmlFor="g-name" className={labelClass}>Nom de la gamme <span className="text-discount">*</span></label>
        <input id="g-name" value={name} onChange={(e) => setName(e.target.value)} className={inputClass}
          placeholder="Ex : Routine visage complète" />
      </div>

      <div>
        <label htmlFor="g-desc" className={labelClass}>Description</label>
        <textarea id="g-desc" value={description} onChange={(e) => setDescription(e.target.value.slice(0, 400))}
          rows={3} className={`${inputClass} h-auto resize-none py-2`} />
      </div>

      <div>
        <label className={labelClass}>Image de la gamme</label>
        <div className="flex items-center gap-4">
          <button type="button" onClick={() => fileRef.current?.click()}
            className="relative flex h-20 w-20 items-center justify-center overflow-hidden rounded-lg border border-dashed border-[#ccc] bg-[#fafafa] text-body hover:border-rose-brand">
            {preview ? <Image src={preview} alt="" fill className="object-cover" unoptimized /> : <ImageIcon className="h-6 w-6" />}
          </button>
          <button type="button" onClick={() => fileRef.current?.click()} className="text-sm font-semibold text-rose-brand hover:underline">
            {preview ? 'Changer' : 'Choisir un fichier'}
          </button>
          <input ref={fileRef} type="file" accept="image/*" className="hidden"
            onChange={(e) => setImageFile(e.target.files?.[0] ?? null)} />
        </div>
      </div>

      <div>
        <label className={labelClass}>Produits de la gamme <span className="text-discount">*</span> <span className="font-normal text-body">(au moins 2)</span></label>
        <FeaturedProductsPicker value={productIds} onChange={setProductIds} vendorSlug={vendor.slug} max={20} />
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label htmlFor="g-price" className={labelClass}>Prix normal (FCFA) <span className="text-discount">*</span></label>
          <input id="g-price" type="number" min="0" step="1" value={price} onChange={(e) => setPrice(e.target.value)} className={inputClass} />
        </div>
        <div>
          <label htmlFor="g-promo" className={labelClass}>Prix promo <span className="font-normal text-body">(optionnel)</span></label>
          <input id="g-promo" type="number" min="0" step="1" value={promoPrice} onChange={(e) => setPromoPrice(e.target.value)}
            className={inputClass} placeholder="—" />
        </div>
      </div>
      {promoPrice !== '' && Number(promoPrice) >= Number(price) && (
        <p className="text-xs text-discount">Le prix promo doit être inférieur au prix normal.</p>
      )}

      <label className="flex items-center gap-2 text-sm text-body">
        <input type="checkbox" checked={showOnBoutique} onChange={(e) => setShowOnBoutique(e.target.checked)}
          className="h-4 w-4 accent-rose-brand" />
        Afficher cette gamme sur la boutique Zayan
      </label>

      <div className="flex gap-3">
        <button type="submit" disabled={!valid || saving}
          className="inline-flex items-center gap-2 rounded-full bg-rose-brand px-6 py-2.5 text-sm font-semibold text-white hover:bg-rose-brand-dark disabled:opacity-50">
          {saving && <Loader2 className="h-4 w-4 animate-spin" />}
          {existing ? 'Enregistrer' : 'Créer la gamme'}
        </button>
        <button type="button" onClick={() => router.push('/vendeur/gammes')}
          className="rounded-full border border-[#e0e0e0] px-5 py-2.5 text-sm font-semibold text-body hover:bg-[#f8f8f8]">
          Annuler
        </button>
      </div>
    </form>
  );
};

export default GammeForm;
