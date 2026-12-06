'use client';
// Médiathèque du site : les images déjà envoyées par la boutique, à
// réutiliser d'une section à l'autre. Une image encore utilisée par le
// brouillon ou le site publié ne se supprime pas (le serveur le refuse).

import Image from 'next/image';
import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import useSWR from 'swr';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/src/components/ui/dialog';
import { ApiError, apiClient } from '@/src/lib/apiClient';

export type LibraryImage = { id: string; url: string; width: number; height: number };

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const TOO_HEAVY = 'L’image dépasse 5 Mo. Choisissez une image plus légère.';
export const IMAGE_TYPES = 'image/jpeg,image/png,image/webp';

export function useStorefrontImages(vendorId: string) {
  const key = `/storefront/images/?vendor=${encodeURIComponent(vendorId)}`;
  const { data, mutate, isLoading } = useSWR<LibraryImage[]>(key, (url: string) => apiClient.get<LibraryImage[]>(url), {
    revalidateOnFocus: false,
  });
  return { images: data ?? [], isLoading, mutate };
}

/** Envoie une image à la médiathèque ; renvoie l'image créée ou lève un message lisible. */
export async function uploadImage(vendorId: string, file: File): Promise<LibraryImage> {
  if (file.size > MAX_IMAGE_BYTES) throw new Error(TOO_HEAVY);
  const body = new FormData();
  body.append('vendor', vendorId);
  body.append('image', file);
  try {
    return await apiClient.post<LibraryImage>('/storefront/images/', body);
  } catch (error) {
    const detail = error instanceof ApiError ? (error.body as { detail?: string } | null)?.detail : null;
    throw new Error(detail || 'L’image n’a pas pu être envoyée. Réessayez.');
  }
}

export default function ImageLibrary({
  open,
  vendorId,
  onChoose,
  onClose,
}: {
  open: boolean;
  vendorId: string;
  onChoose: (image: LibraryImage) => void;
  onClose: () => void;
}) {
  const { images, isLoading, mutate } = useStorefrontImages(vendorId);
  const [message, setMessage] = useState<string | null>(null);

  const remove = async (image: LibraryImage) => {
    setMessage(null);
    try {
      await apiClient.delete(`/storefront/images/${image.id}/?vendor=${encodeURIComponent(vendorId)}`);
      mutate(images.filter((item) => item.id !== image.id), { revalidate: false });
    } catch (error) {
      const detail = error instanceof ApiError ? (error.body as { detail?: string } | null)?.detail : null;
      setMessage(detail || 'L’image n’a pas pu être supprimée.');
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="cockpit flex max-h-[85vh] max-w-2xl flex-col bg-cockpit-surface-lowest font-cockpit-body">
        <DialogTitle className="font-cockpit-display text-lg font-bold text-cockpit-on-surface">Médiathèque</DialogTitle>
        <DialogDescription className="text-sm text-cockpit-on-surface-variant">
          Les images envoyées pour votre site. Choisissez celle à utiliser.
        </DialogDescription>
        {message && <p role="alert" className="rounded-lg bg-cockpit-error-container px-3 py-2 text-sm text-cockpit-on-error-container">{message}</p>}
        {isLoading ? (
          <p className="text-sm text-cockpit-on-surface-variant">Chargement…</p>
        ) : images.length === 0 ? (
          <p className="rounded-xl border border-dashed border-cockpit-outline-variant/60 px-4 py-8 text-center text-sm text-cockpit-on-surface-variant">
            Aucune image pour l’instant. Envoyez-en une depuis une section.
          </p>
        ) : (
          <ul className="grid grid-cols-2 gap-3 overflow-y-auto sm:grid-cols-3">
            {images.map((image) => (
              <li key={image.id} className="group relative">
                <button
                  type="button"
                  onClick={() => {
                    onChoose(image);
                    onClose();
                  }}
                  className="relative block aspect-[4/3] w-full overflow-hidden rounded-lg bg-cockpit-surface-low ring-1 ring-cockpit-outline-variant/40 hover:ring-2 hover:ring-cockpit-primary-container focus-visible:outline-2 focus-visible:outline-cockpit-primary-container"
                >
                  <Image src={image.url} alt="" fill sizes="220px" className="object-cover" />
                  <span className="sr-only">Choisir cette image</span>
                </button>
                <button
                  type="button"
                  aria-label="Supprimer l’image de la médiathèque"
                  onClick={() => remove(image)}
                  className="absolute right-1.5 top-1.5 grid h-8 w-8 place-items-center rounded-md bg-white/90 text-cockpit-on-surface shadow-sm hover:text-cockpit-error"
                >
                  <Trash2 className="h-4 w-4" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}
