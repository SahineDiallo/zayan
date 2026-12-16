// Capture dans un cadre de téléphone, partagée par le haut de page (caisse) et
// la section du site (la même boutique de démonstration dans chaque thème,
// public/presentation/themes).

import Image, { type StaticImageData } from 'next/image';
import bissap from '@/public/presentation/themes/bissap.png';
import karite from '@/public/presentation/themes/karite.png';
import saloum from '@/public/presentation/themes/saloum.png';
import teranga from '@/public/presentation/themes/teranga.png';
import thiouraye from '@/public/presentation/themes/thiouraye.png';
import type { ThemeId } from '@/src/lib/storefront/types';

export const THEME_SHOT: Record<ThemeId, StaticImageData> = {
  KARITE: karite,
  BISSAP: bissap,
  SALOUM: saloum,
  TERANGA: teranga,
  THIOURAYE: thiouraye,
};

/** `small` : cadre plus fin pour un téléphone affiché petit. */
export default function PhoneShot({
  src,
  alt,
  sizes,
  small = false,
  priority = false,
}: {
  src: StaticImageData;
  alt: string;
  sizes: string;
  small?: boolean;
  priority?: boolean;
}) {
  return (
    <div
      className={`bg-neutral-950 shadow-[0_30px_60px_-30px_rgba(36,6,26,0.55)] ${small ? 'rounded-[1rem] p-1 sm:rounded-[1.5rem] sm:p-1.5' : 'rounded-[1.6rem] p-1.5'}`}
    >
      <Image
        src={src}
        alt={alt}
        placeholder="blur"
        sizes={sizes}
        priority={priority}
        className={`h-auto w-full ${small ? 'rounded-[0.75rem] sm:rounded-[1.15rem]' : 'rounded-[1.25rem]'}`}
      />
    </div>
  );
}
