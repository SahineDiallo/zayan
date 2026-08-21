'use client';

import { useEffect } from 'react';
import type { ProductVideo } from '@/src/lib/api';

interface ProductVideosProps {
  videos: ProductVideo[];
}

const TIKTOK_EMBED_SRC = 'https://www.tiktok.com/embed.js';

const ProductVideos = ({ videos }: ProductVideosProps) => {
  useEffect(() => {
    if (videos.length === 0) return;
    // TikTok's embed.js only auto-renders <blockquote class="tiktok-embed">
    // elements present in the DOM at the moment it loads — it doesn't watch
    // for new ones. Since this page is client-routed (a vendor/customer can
    // navigate from one product straight to another), re-adding the script
    // on every mount forces a fresh render pass for the current product's
    // videos rather than showing stale/empty embeds.
    const existing = document.querySelector(`script[src="${TIKTOK_EMBED_SRC}"]`);
    existing?.remove();
    const script = document.createElement('script');
    script.src = TIKTOK_EMBED_SRC;
    script.async = true;
    document.body.appendChild(script);
  }, [videos]);

  if (videos.length === 0) return null;

  return (
    <section className="site-container px-4 py-10 md:py-14 border-t border-[#eee]">
      <h2 className="text-2xl md:text-3xl font-bold text-foreground mb-6">Vidéos</h2>
      <div className="flex flex-wrap justify-center gap-6">
        {videos.map((v) => (
          <blockquote
            key={v.pkId}
            className="tiktok-embed"
            cite={v.tiktok_url}
            style={{ maxWidth: 325, minWidth: 280 }}
          >
            <section />
          </blockquote>
        ))}
      </div>
    </section>
  );
};

export default ProductVideos;
