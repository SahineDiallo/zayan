'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { CheckCircle2, Share2 } from 'lucide-react';
import { useVendor, type StorefrontTemplateId } from '@/src/hooks/useVendor';
import { apiClient } from '@/src/lib/apiClient';
import { extractErrorMessage } from '@/src/lib/errors';
import { cockpitInputClass, cockpitLabelClass } from '@/src/components/cockpit/Input';
import FeaturedProductsPicker from '@/src/components/vendeur/FeaturedProductsPicker';
import VendorBannerGallery from '@/src/components/vendeur/VendorBannerGallery';
import VendorTestimonialManager from '@/src/components/vendeur/VendorTestimonialManager';
import NoSectionAccess from '@/src/components/vendeur/NoSectionAccess';
import ShareToast from '@/src/components/ui/ShareToast';
import { shopLink } from '@/src/lib/shopUrl';

const TEMPLATES: { id: StorefrontTemplateId; name: string; description: string; preview: string }[] = [
  { id: 'MINIMAL', name: 'Minimal', description: 'Centré, typographique, épuré.', preview: '/storefront-previews/minimal.jpg' },
  { id: 'SPLIT', name: 'Duo', description: 'Bannière et informations côte à côte.', preview: '/storefront-previews/split.jpg' },
  { id: 'EDITORIAL', name: 'Éditorial', description: 'Grande bannière façon magazine.', preview: '/storefront-previews/editorial.jpg' },
  { id: 'COSMIKA', name: 'Cosmika', description: 'Boutique riche : catégories, promos, nouveautés, avis.', preview: '/storefront-previews/cosmika.jpg' },
  { id: 'PANORAMA', name: 'Panorama', description: 'Hero fractionné, bannière panoramique, carrousel de catégories.', preview: '/storefront-previews/panorama.jpg' },
  { id: 'VITRINE', name: 'Vitrine', description: 'Vedette en premier, filtres par catégorie, mosaïque de bannières.', preview: '/storefront-previews/vitrine.jpg' },
];

const VendeurBoutiquePage = () => {
  const { vendor, refresh } = useVendor();

  const [template, setTemplate] = useState<StorefrontTemplateId>('MINIMAL');
  const [headline, setHeadline] = useState('');
  const [subheadline, setSubheadline] = useState('');
  const [featuredIds, setFeaturedIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [showShareToast, setShowShareToast] = useState(false);

  useEffect(() => {
    if (!vendor) return;
    setTemplate(vendor.storefront_template);
    setHeadline(vendor.storefront_headline);
    setSubheadline(vendor.storefront_subheadline);
    setFeaturedIds(vendor.featured_products.map((p) => p.pkId));
  }, [vendor]);

  if (!vendor) return null;
  if (!vendor.my_permissions?.storefront) return <NoSectionAccess />;

  const handleShare = async () => {
    const url = new URL(shopLink(vendor.slug), window.location.origin).href;
    if (navigator.share) {
      try {
        await navigator.share({ title: vendor.name, url });
      } catch {
        // user cancelled — no-op
      }
    } else {
      await navigator.clipboard.writeText(url);
      setShowShareToast(true);
      setTimeout(() => setShowShareToast(false), 2500);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaved(false);
    setSaving(true);
    try {
      await apiClient.patch(`/vendors/${vendor.slug}/`, {
        storefront_template: template,
        storefront_headline: headline,
        storefront_subheadline: subheadline,
        featured_product_ids: featuredIds,
      });
      await refresh();
      setSaved(true);
    } catch (err) {
      setError(extractErrorMessage(err, "Une erreur est survenue lors de l'enregistrement."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 font-cockpit-body">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="font-cockpit-display text-2xl font-bold text-cockpit-on-surface">Ma boutique</h1>
          <p className="text-sm text-cockpit-on-surface-variant mt-1">
            Personnalisez la page publique de votre boutique.
          </p>
        </div>
        {vendor.status === 'APPROVED' && (
          <div className="flex items-center gap-4">
            <Link
              href={shopLink(vendor.slug)}
              className="text-sm font-semibold text-cockpit-primary-container hover:underline"
            >
              Voir la boutique
            </Link>
            <button
              type="button"
              onClick={handleShare}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-cockpit-primary-container hover:underline"
            >
              <Share2 className="w-3.5 h-3.5" />
              Partager
            </button>
          </div>
        )}
      </div>

      {vendor.status !== 'APPROVED' && (
        <p className="text-sm text-cockpit-on-surface-variant bg-cockpit-surface-low border border-cockpit-outline-variant/40 rounded-xl px-4 py-3">
          Votre boutique n&apos;est pas encore approuvée — cette page ne sera visible publiquement qu&apos;une fois votre boutique approuvée.
        </p>
      )}

      <form onSubmit={handleSubmit} className="border border-cockpit-outline-variant/40 rounded-xl p-5 space-y-5">
        {error && (
          <p className="text-sm text-cockpit-error bg-cockpit-error-container border border-cockpit-error/30 rounded-lg px-3 py-2">{error}</p>
        )}
        {saved && (
          <p className="flex items-center gap-1.5 text-sm text-cockpit-success bg-cockpit-success/10 border border-cockpit-success/30 rounded-lg px-3 py-2">
            <CheckCircle2 className="w-4 h-4" />
            Modifications enregistrées.
          </p>
        )}

        {/* Template picker */}
        <div>
          <label className={cockpitLabelClass}>Modèle</label>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {TEMPLATES.map((t) => {
              const active = template === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTemplate(t.id)}
                  className={`text-left overflow-hidden border rounded-xl transition-colors ${
                    active ? 'border-cockpit-primary-container ring-1 ring-primary' : 'border-cockpit-outline-variant/40 hover:border-cockpit-primary-container/50'
                  }`}
                >
                  <div className="relative aspect-[4/3] w-full bg-cockpit-surface-low">
                    <Image src={t.preview} alt={`Aperçu du modèle ${t.name}`} fill sizes="260px" className="object-cover object-top" />
                  </div>
                  <div className={`p-3.5 ${active ? 'bg-cockpit-primary-container/5' : ''}`}>
                    <p className="text-sm font-semibold text-cockpit-on-surface">{t.name}</p>
                    <p className="text-xs text-cockpit-on-surface-variant mt-1">{t.description}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Headline / subheadline */}
        <div>
          <label htmlFor="storefront-headline" className={cockpitLabelClass}>
            Titre <span className="text-cockpit-on-surface-variant font-normal">(optionnel — le nom de la boutique est utilisé par défaut)</span>
          </label>
          <input
            id="storefront-headline"
            type="text"
            value={headline}
            onChange={(e) => setHeadline(e.target.value)}
            placeholder={vendor.name}
            className={cockpitInputClass}
          />
        </div>

        <div>
          <label htmlFor="storefront-subheadline" className={cockpitLabelClass}>
            Sous-titre <span className="text-cockpit-on-surface-variant font-normal">(optionnel)</span>
          </label>
          <input
            id="storefront-subheadline"
            type="text"
            value={subheadline}
            onChange={(e) => setSubheadline(e.target.value)}
            placeholder="Ex : Cosmétiques naturels faits à Dakar"
            className={cockpitInputClass}
          />
        </div>

        {/* Featured products */}
        <FeaturedProductsPicker
          value={featuredIds}
          onChange={setFeaturedIds}
          vendorSlug={vendor.slug}
        />

        <button
          type="submit"
          disabled={saving}
          className="bg-cockpit-primary-container hover:bg-cockpit-primary transition-colors text-white text-sm font-semibold px-7 py-2.5 rounded-xl disabled:opacity-60"
        >
          {saving ? 'Enregistrement...' : 'Enregistrer'}
        </button>
      </form>

      <div className="border border-cockpit-outline-variant/40 rounded-xl p-5">
        <VendorBannerGallery vendorId={vendor.id} banners={vendor.banners} onChange={refresh} />
      </div>

      <div className="border border-cockpit-outline-variant/40 rounded-xl p-5">
        <VendorTestimonialManager vendorId={vendor.id} testimonials={vendor.testimonials} onChange={refresh} />
      </div>

      <ShareToast show={showShareToast} />
    </div>
  );
};

export default VendeurBoutiquePage;
