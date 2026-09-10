'use client';

import { useState } from 'react';
import Image from 'next/image';
import { Store } from 'lucide-react';
import { hasRealImage } from '@/src/lib/utils';

interface VendorLogoProps {
  src: string | null;
  name: string;
  className?: string;
  sizePx?: number;
}

// Falls back to a branded circle when a vendor hasn't uploaded a logo, and
// also when it has one set but the file itself is missing/broken (onError) —
// hasRealImage alone can't catch a 404 on an otherwise-valid-looking URL.
export const VendorLogo = ({ src, name, className = '', sizePx = 48 }: VendorLogoProps) => {
  const [broken, setBroken] = useState(false);
  const showImage = hasRealImage(src) && !broken;

  return (
    <div className={`relative overflow-hidden rounded-full bg-gradient-to-br from-primary/15 to-primary/5 ${className}`}>
      {showImage ? (
        <Image src={src!} alt={name} fill sizes={`${sizePx}px`} className="object-cover" onError={() => setBroken(true)} />
      ) : (
        <div className="w-full h-full flex items-center justify-center">
          <Store className="w-1/2 h-1/2 text-primary" />
        </div>
      )}
    </div>
  );
};

interface VendorBannerProps {
  src: string | null;
  name: string;
  className?: string;
}

export const VendorBanner = ({ src, name, className = '' }: VendorBannerProps) => {
  const [broken, setBroken] = useState(false);
  const showImage = hasRealImage(src) && !broken;

  return (
    <div className={`relative overflow-hidden ${className}`}>
      {showImage ? (
        <Image src={src!} alt="" fill sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw" className="object-cover" onError={() => setBroken(true)} />
      ) : (
        <div className="w-full h-full bg-gradient-to-br from-primary/20 via-primary/8 to-[#f8f8f8] flex items-center justify-center">
          <Store className="w-8 h-8 text-primary/30" aria-label={name} />
        </div>
      )}
    </div>
  );
};
