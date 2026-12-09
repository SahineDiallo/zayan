'use client';

import { useState } from 'react';
import { Play } from 'lucide-react';
import type { ProductVideo } from '@/src/lib/api';

interface ProductVideosProps {
  videos: ProductVideo[];
}

function extractTikTokVideoId(url: string): string | undefined {
  return url.match(/\/video\/(\d+)/)?.[1];
}

const ProductVideos = ({ videos }: ProductVideosProps) => {
  const withIds = videos
    .map((video) => ({ video, videoId: extractTikTokVideoId(video.tiktok_url) }))
    .filter((v): v is { video: ProductVideo; videoId: string } => Boolean(v.videoId));

  const [activeId, setActiveId] = useState<string | null>(withIds[0]?.video.pkId ?? null);

  if (withIds.length === 0) return null;

  return (
    <section className="border-t border-[var(--line,#eee)] py-10 md:py-14">
      <h2 className="site-container px-4 text-2xl md:text-3xl font-bold text-foreground mb-6">Vidéos</h2>

      {/* Desktop / tablet: restyled from the original site's "Résultats Réels"
          section — one active card, full-size and playing, the rest smaller
          and dimmed; click one to make it active. Only the active card
          autoplays (others load lazily, muted, no autoplay) — a wall of
          simultaneously-streaming embeds is both bad UX and the likely
          reason TikTok's embed endpoint throttled this site during testing. */}
      <div className="hidden md:flex site-container px-4 items-center justify-center gap-4 overflow-x-auto py-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {withIds.map(({ video, videoId }) => {
          const isActive = activeId === video.pkId;
          return (
            <div
              key={video.pkId}
              className={`relative shrink-0 rounded-2xl overflow-hidden bg-foreground shadow-xl transition-all duration-500 ease-in-out aspect-[325/578] ${
                isActive ? 'w-[300px] z-10' : 'w-[180px] opacity-60 grayscale hover:opacity-100'
              }`}
            >
              <iframe
                src={`https://www.tiktok.com/embed/v2/${videoId}?autoplay=${isActive ? 1 : 0}&muted=1`}
                loading="lazy"
                scrolling="no"
                className={`w-full h-full border-0 ${isActive ? '' : 'pointer-events-none'}`}
                allow="autoplay; encrypted-media; picture-in-picture"
                allowFullScreen
                title={`Vidéo TikTok ${video.position + 1}`}
              />
              {!isActive && (
                <button
                  type="button"
                  onClick={() => setActiveId(video.pkId)}
                  aria-label="Lire cette vidéo"
                  className="absolute inset-0 flex items-center justify-center bg-black/10 hover:bg-black/5 transition-colors"
                >
                  <span className="w-12 h-12 rounded-full bg-white/90 flex items-center justify-center backdrop-blur-md">
                    <Play className="w-5 h-5 text-foreground ml-0.5" />
                  </span>
                </button>
              )}
            </div>
          );
        })}
      </div>

      {/* Mobile: TikTok-style vertical snap-scroll — one full-bleed video per
          screen, swipe up/down between them, matching the native TikTok feed
          interaction instead of a side-scrolling row. Autoplay stays here
          since only one video is ever really in view at a time; loading="lazy"
          still keeps videos further down the list from all fetching at once. */}
      <div className="md:hidden h-[75vh] overflow-y-auto snap-y snap-mandatory scroll-smooth [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {withIds.map(({ video, videoId }) => (
          <div
            key={video.pkId}
            className="h-full w-full flex items-center justify-center snap-start snap-always px-4"
          >
            <iframe
              src={`https://www.tiktok.com/embed/v2/${videoId}?autoplay=1&muted=1`}
              loading="lazy"
              scrolling="no"
              className="border-0 rounded-lg h-full w-auto aspect-[325/578] max-w-full"
              allow="autoplay; encrypted-media; picture-in-picture"
              allowFullScreen
              title={`Vidéo TikTok ${video.position + 1}`}
            />
          </div>
        ))}
      </div>
    </section>
  );
};

export default ProductVideos;
