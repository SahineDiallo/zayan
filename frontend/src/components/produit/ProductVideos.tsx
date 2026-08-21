'use client';

import { useEffect } from 'react';
import type { ProductVideo } from '@/src/lib/api';

interface ProductVideosProps {
  videos: ProductVideo[];
}

const TIKTOK_EMBED_SRC = 'https://www.tiktok.com/embed.js';

declare global {
  interface Window {
    tiktokEmbed?: { lib?: { render?: (elements?: HTMLElement[]) => void } };
  }
}

function extractTikTokVideoId(url: string): string | undefined {
  return url.match(/\/video\/(\d+)/)?.[1];
}

const ProductVideos = ({ videos }: ProductVideosProps) => {
  useEffect(() => {
    if (videos.length === 0) return;
    // TikTok's real embed script needs data-video-id to actually resolve the
    // video — cite alone isn't enough, it silently renders "Video currently
    // unavailable" without it. It also only scans the DOM for
    // <blockquote class="tiktok-embed"> once at script-load time; on later
    // client-side navigations (this is an SPA) it exposes
    // window.tiktokEmbed.lib.render() to force a re-scan instead of needing
    // the script reloaded.
    if (window.tiktokEmbed?.lib?.render) {
      window.tiktokEmbed.lib.render();
      return;
    }
    if (document.querySelector(`script[src="${TIKTOK_EMBED_SRC}"]`)) return;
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
            data-video-id={extractTikTokVideoId(v.tiktok_url)}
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
