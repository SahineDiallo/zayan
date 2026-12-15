'use client';

import { useState } from 'react';
import Image from 'next/image';
import { Play } from 'lucide-react';
import type { ProductVideo } from '@/src/lib/api';
import { tiktokAccount, tiktokVideoId } from '@/src/lib/video/tiktok';

interface ProductVideosProps {
  videos: ProductVideo[];
  /** Photo du produit, affichée sur chaque carte avant la lecture. */
  poster?: string;
  productName: string;
}

// Une rangée de cartes verticales, au format TikTok. Aucune vidéo n'est
// chargée à l'ouverture de la page : chaque carte montre la photo du produit
// et un bouton de lecture, et le lecteur TikTok ne se charge qu'au clic. La
// page reste rapide, rien ne démarre tout seul, et une seule vidéo joue à la
// fois. Sur téléphone, la rangée défile au doigt, sans piéger le défilement
// de la page comme l'ancien bloc vertical.
const ProductVideos = ({ videos, poster, productName }: ProductVideosProps) => {
  const playable = [...videos]
    .sort((a, b) => a.position - b.position)
    .map((video) => ({ video, videoId: tiktokVideoId(video.tiktok_url) }))
    .filter((v): v is { video: ProductVideo; videoId: string } => Boolean(v.videoId));

  const [activeId, setActiveId] = useState<string | null>(null);

  if (playable.length === 0) return null;

  return (
    <section className="border-t border-[var(--line,#eee)] py-10 md:py-14" aria-labelledby="product-videos-title">
      <div className="site-container px-4 mb-6">
        <h2 id="product-videos-title" className="text-2xl md:text-3xl font-bold text-foreground">
          {playable.length > 1 ? 'En vidéos' : 'En vidéo'}
        </h2>
      </div>

      <div className="overflow-x-auto snap-x snap-mandatory [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <ul className="flex gap-4 w-max mx-auto px-4 pb-2">
          {playable.map(({ video, videoId }, index) => {
            const isActive = activeId === video.pkId;
            const account = tiktokAccount(video.tiktok_url);
            const label = `Vidéo ${index + 1}${account ? ` de ${account}` : ''}`;
            return (
              <li
                key={video.pkId}
                className="relative shrink-0 snap-center w-[68vw] max-w-[300px] sm:w-[260px] aspect-[325/578] rounded-2xl overflow-hidden bg-foreground shadow-lg"
              >
                {isActive ? (
                  <iframe
                    src={`https://www.tiktok.com/embed/v2/${videoId}?autoplay=1&muted=1`}
                    className="absolute inset-0 w-full h-full border-0"
                    allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                    allowFullScreen
                    title={`${label}, ${productName}`}
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => setActiveId(video.pkId)}
                    aria-label={`Lire la ${label.charAt(0).toLowerCase()}${label.slice(1)}`}
                    className="group absolute inset-0 w-full h-full text-left focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-white/80"
                  >
                    {poster && (
                      <Image
                        src={poster}
                        alt=""
                        fill
                        sizes="(min-width: 640px) 260px, 68vw"
                        unoptimized
                        className="object-cover transition-transform duration-500 group-hover:scale-105 motion-reduce:transition-none motion-reduce:group-hover:scale-100"
                      />
                    )}
                    <span className="absolute inset-0 bg-linear-to-t from-black/75 via-black/20 to-black/10" aria-hidden="true" />
                    <span className="absolute inset-0 flex items-center justify-center" aria-hidden="true">
                      <span className="w-16 h-16 rounded-full bg-white/95 shadow-xl flex items-center justify-center transition-transform group-hover:scale-110 motion-reduce:transition-none">
                        <Play className="w-7 h-7 text-black ml-1" fill="currentColor" />
                      </span>
                    </span>
                    <span className="absolute left-4 right-4 bottom-4 text-white" aria-hidden="true">
                      <span className="block text-sm font-semibold truncate">{account ?? 'TikTok'}</span>
                      <span className="block text-xs text-white/80">Vidéo {index + 1} sur {playable.length}</span>
                    </span>
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
};

export default ProductVideos;
