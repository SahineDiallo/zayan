'use client';
// Image d'une section : envoyer (aperçu local pendant l'envoi) ou choisir
// dans la médiathèque, puis la décrire.

import Image from 'next/image';
import { ImageIcon, Loader2 } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { cockpitLabelClass } from '@/src/components/cockpit/Input';
import type { ImageRef } from '@/src/lib/storefront/types';
import { useEditor } from '../EditorContext';
import ImageLibrary, { IMAGE_TYPES, uploadImage, useStorefrontImages } from './ImageLibrary';
import TextField, { FieldError } from './TextField';

const button =
  'h-9 rounded-lg border border-cockpit-outline-variant/50 px-3 text-sm font-semibold text-cockpit-on-surface hover:bg-cockpit-surface-low disabled:opacity-50';

export default function ImageField({
  label,
  value,
  onChange,
  optional = false,
  error,
  altError,
}: {
  label: string;
  value: ImageRef | null;
  onChange: (image: ImageRef | null) => void;
  optional?: boolean;
  error?: string;
  altError?: string;
}) {
  const id = useId();
  const { vendor } = useEditor();
  const { images, mutate } = useStorefrontImages(vendor.id);
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const current = value ? images.find((image) => image.id === value.id) : undefined;

  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview);
  }, [preview]);

  const send = async (file: File) => {
    setUploadError(null);
    setPreview(URL.createObjectURL(file));
    try {
      const image = await uploadImage(vendor.id, file);
      await mutate([image, ...images], { revalidate: false });
      onChange({ id: image.id, alt: value?.alt ?? '' });
    } catch (failure) {
      setUploadError((failure as Error).message);
    } finally {
      setPreview(null);
    }
  };

  const shown = preview ?? current?.url ?? null;
  return (
    <div className="space-y-2">
      <p className={cockpitLabelClass} id={`${id}-label`}>
        {label}
        {optional && <span className="font-normal"> (facultatif)</span>}
      </p>
      <div className="flex items-center gap-3">
        <div className="relative grid h-20 w-28 shrink-0 place-items-center overflow-hidden rounded-lg bg-cockpit-surface-low ring-1 ring-cockpit-outline-variant/40">
          {shown ? (
            <Image src={shown} alt="" fill sizes="112px" className="object-cover" unoptimized={Boolean(preview)} />
          ) : (
            <ImageIcon className="h-6 w-6 text-cockpit-on-surface-variant/60" aria-hidden />
          )}
          {preview && (
            <span className="absolute inset-0 grid place-items-center bg-black/35">
              <Loader2 className="h-5 w-5 animate-spin text-white" aria-label="Envoi en cours" />
            </span>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={Boolean(preview)} onClick={() => input.current?.click()} className={button}>
            {value ? 'Remplacer' : 'Envoyer une image'}
          </button>
          <button type="button" onClick={() => setLibraryOpen(true)} className={button}>
            Médiathèque
          </button>
          {optional && value && (
            <button type="button" onClick={() => onChange(null)} className="h-9 px-2 text-sm font-semibold text-cockpit-on-surface-variant hover:text-cockpit-error">
              Retirer
            </button>
          )}
        </div>
        <input
          ref={input}
          type="file"
          accept={IMAGE_TYPES}
          aria-labelledby={`${id}-label`}
          className="sr-only"
          tabIndex={-1}
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (file) send(file);
          }}
        />
      </div>
      <p className="text-xs text-cockpit-on-surface-variant">JPEG, PNG ou WebP, 5 Mo au plus.</p>
      <FieldError id={`${id}-error`} message={uploadError ?? error} />
      {value && (
        <TextField
          label="Description de l’image"
          optional
          value={value.alt}
          max={150}
          error={altError}
          hint="Ce que montre l’image : elle aide les personnes malvoyantes et le référencement."
          onChange={(alt) => onChange({ ...value, alt })}
        />
      )}
      <ImageLibrary
        open={libraryOpen}
        vendorId={vendor.id}
        onChoose={(image) => onChange({ id: image.id, alt: value?.alt ?? '' })}
        onClose={() => setLibraryOpen(false)}
      />
    </div>
  );
}
