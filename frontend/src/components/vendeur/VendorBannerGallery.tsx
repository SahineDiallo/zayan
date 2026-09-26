'use client';

import { useRef, useState } from 'react';
import Image from 'next/image';
import { ArrowLeft, ArrowRight, Loader2, Trash2, Upload } from 'lucide-react';
import { apiClient } from '@/src/lib/apiClient';
import { extractErrorMessage } from '@/src/lib/errors';
import { cockpitLabelClass } from '@/src/components/cockpit/Input';
import type { VendorBannerMini } from '@/src/hooks/useVendor';

interface VendorBannerGalleryProps {
  vendorId: string;
  banners: VendorBannerMini[];
  onChange: () => void;
}

const MAX_BANNERS = 5;

const VendorBannerGallery = ({ vendorId, banners, onChange }: VendorBannerGalleryProps) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setError(null);
    setUploading(true);
    try {
      let position = banners.length;
      for (const file of Array.from(files)) {
        if (position >= MAX_BANNERS) break;
        const formData = new FormData();
        formData.append('image', file);
        formData.append('vendor', vendorId);
        formData.append('position', String(position));
        await apiClient.post('/vendors/banners/', formData);
        position += 1;
      }
      onChange();
    } catch (err) {
      setError(extractErrorMessage(err, "Une erreur est survenue lors de l'envoi des images."));
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDelete = async (bannerId: string) => {
    setError(null);
    try {
      await apiClient.delete(`/vendors/banners/${bannerId}/`);
      onChange();
    } catch (err) {
      setError(extractErrorMessage(err, "Une erreur est survenue lors de la suppression."));
    }
  };

  const handleReorder = async (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= banners.length) return;
    setError(null);
    const a = banners[index];
    const b = banners[targetIndex];
    try {
      await Promise.all([
        apiClient.patch(`/vendors/banners/${a.id}/`, { position: b.position }),
        apiClient.patch(`/vendors/banners/${b.id}/`, { position: a.position }),
      ]);
      onChange();
    } catch (err) {
      setError(extractErrorMessage(err, 'Une erreur est survenue lors du réordonnancement.'));
    }
  };

  const atLimit = banners.length >= MAX_BANNERS;

  return (
    <div className="font-cockpit-body">
      <label className={cockpitLabelClass}>
        Bannières <span className="text-cockpit-on-surface-variant font-normal">({banners.length}/{MAX_BANNERS})</span>
      </label>
      {error && (
        <p className="mb-3 text-sm text-cockpit-error bg-cockpit-error-container border border-cockpit-error/30 rounded-lg px-3 py-2">
          {error}
        </p>
      )}
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 mb-3">
        {banners.map((banner, index) => (
          <div key={banner.id} className="relative group aspect-square border border-cockpit-outline-variant/40 rounded-xl overflow-hidden bg-cockpit-surface-low">
            <Image src={banner.image} alt="" fill sizes="150px" className="object-cover" />
            <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-1">
              <button
                type="button"
                onClick={() => handleReorder(index, -1)}
                disabled={index === 0}
                aria-label="Déplacer à gauche"
                className="p-1.5 bg-cockpit-surface-lowest rounded-full disabled:opacity-40"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => handleDelete(banner.id)}
                aria-label="Supprimer"
                className="p-1.5 bg-cockpit-surface-lowest rounded-full text-cockpit-error"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => handleReorder(index, 1)}
                disabled={index === banners.length - 1}
                aria-label="Déplacer à droite"
                className="p-1.5 bg-cockpit-surface-lowest rounded-full disabled:opacity-40"
              >
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ))}

        {!atLimit && (
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
            className="aspect-square border border-dashed border-cockpit-outline-variant/40 rounded-xl flex flex-col items-center justify-center gap-1.5 text-cockpit-on-surface-variant hover:border-cockpit-primary-container hover:text-cockpit-primary-container transition-colors disabled:opacity-60"
          >
            {uploading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Upload className="w-5 h-5" />}
            <span className="text-xs font-medium">{uploading ? 'Envoi...' : 'Ajouter'}</span>
          </button>
        )}
      </div>
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => handleFiles(e.target.files)}
      />
    </div>
  );
};

export default VendorBannerGallery;
