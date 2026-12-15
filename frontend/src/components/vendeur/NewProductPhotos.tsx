'use client';

import { useEffect, useRef } from 'react';
import Image from 'next/image';
import { ImagePlus, Star, X } from 'lucide-react';
import { moveItem } from '@/src/lib/produit/creation';

export type PendingPhoto = { id: string; file: File; url: string };

interface NewProductPhotosProps {
  photos: PendingPhoto[];
  onChange: (photos: PendingPhoto[]) => void;
  inputRef?: React.RefObject<HTMLInputElement | null>;
}

// Photos choisies avant la création : elles restent dans le navigateur et
// partent juste après le produit. La première devient la photo principale.
const NewProductPhotos = ({ photos, onChange, inputRef }: NewProductPhotosProps) => {
  const ownRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = inputRef ?? ownRef;
  const photosRef = useRef(photos);

  useEffect(() => {
    photosRef.current = photos;
  }, [photos]);

  // Libère les aperçus en quittant la page.
  useEffect(() => () => photosRef.current.forEach((p) => URL.revokeObjectURL(p.url)), []);

  const addFiles = (files: FileList | null) => {
    if (!files?.length) return;
    const added = Array.from(files)
      .filter((file) => file.type.startsWith('image/'))
      .map((file) => ({ id: `${file.name}-${file.size}-${Math.random()}`, file, url: URL.createObjectURL(file) }));
    onChange([...photos, ...added]);
  };

  const remove = (id: string) => {
    const photo = photos.find((p) => p.id === id);
    if (photo) URL.revokeObjectURL(photo.url);
    onChange(photos.filter((p) => p.id !== id));
  };

  return (
    <div>
      <div className="grid grid-cols-3 sm:grid-cols-4 gap-3">
        {photos.map((photo, index) => (
          <div
            key={photo.id}
            className="relative aspect-square overflow-hidden rounded-xl border border-cockpit-outline-variant/40 bg-cockpit-surface-low"
          >
            <Image src={photo.url} alt="" fill unoptimized sizes="150px" className="object-cover" />
            {index === 0 ? (
              <span className="absolute left-1.5 top-1.5 rounded-full bg-cockpit-primary-container px-2 py-0.5 text-[11px] font-semibold text-white">
                Principale
              </span>
            ) : (
              <button
                type="button"
                onClick={() => onChange(moveItem(photos, index, 0))}
                aria-label="Mettre en photo principale"
                title="Mettre en photo principale"
                className="absolute left-1.5 top-1.5 rounded-full bg-cockpit-surface-lowest/90 p-1.5 text-cockpit-on-surface-variant shadow-sm hover:text-cockpit-primary-container"
              >
                <Star className="h-3.5 w-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => remove(photo.id)}
              aria-label="Retirer cette photo"
              title="Retirer"
              className="absolute right-1.5 top-1.5 rounded-full bg-cockpit-surface-lowest/90 p-1.5 text-cockpit-error shadow-sm"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className={`flex flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-cockpit-outline-variant text-cockpit-on-surface-variant transition-colors hover:border-cockpit-primary-container hover:text-cockpit-primary-container ${
            photos.length ? 'aspect-square' : 'col-span-3 sm:col-span-4 py-8'
          }`}
        >
          <ImagePlus className="h-6 w-6" />
          <span className="text-sm font-semibold">{photos.length ? 'Ajouter' : 'Ajouter des photos'}</span>
          {!photos.length && (
            <span className="px-4 text-center text-xs">Depuis la galerie ou l’appareil photo du téléphone</span>
          )}
        </button>
      </div>
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          addFiles(e.target.files);
          e.target.value = '';
        }}
      />
    </div>
  );
};

export default NewProductPhotos;
