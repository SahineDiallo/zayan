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
    // TikTok's embed script only scans the DOM for
    // <blockquote class="tiktok-embed"> once, the moment it first executes,
    // and guards itself against re-running (it checks window.tiktokEmbed
    // internally). On a full page load that's fine — but this is a
    // client-routed SPA, so navigating from one product straight to another
    // reuses the same document: the script tag from the first product is
    // still there and window.tiktokEmbed is already set, so simply removing
    // the old <script> element (what this used to do) left that guard
    // in place and the new product's videos never got scanned — only a hard
    // refresh forced the script to execute from scratch again. Clearing the
    // global alongside the script tag forces a genuinely fresh execution
    // every time this section mounts with real videos.
    document.querySelector(`script[src="${TIKTOK_EMBED_SRC}"]`)?.remove();
    delete window.tiktokEmbed;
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
