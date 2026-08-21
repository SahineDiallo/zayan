import type { ProductVideo } from '@/src/lib/api';

interface ProductVideosProps {
  videos: ProductVideo[];
}

function extractTikTokVideoId(url: string): string | undefined {
  return url.match(/\/video\/(\d+)/)?.[1];
}

const ProductVideos = ({ videos }: ProductVideosProps) => {
  if (videos.length === 0) return null;

  return (
    <section className="site-container px-4 py-10 md:py-14 border-t border-[#eee]">
      <h2 className="text-2xl md:text-3xl font-bold text-foreground mb-6">Vidéos</h2>
      <div className="flex flex-wrap justify-center gap-6">
        {videos.map((v) => {
          const videoId = extractTikTokVideoId(v.tiktok_url);
          if (!videoId) return null;
          return (
            <iframe
              key={v.pkId}
              src={`https://www.tiktok.com/embed/v2/${videoId}?autoplay=1&muted=1`}
              // TikTok's v2 embed is a self-contained player: no external
              // script to load/re-scan, so unlike the old blockquote+embed.js
              // approach it renders correctly on client-side navigation
              // between products (no hard refresh needed) since it's just a
              // plain iframe with its own src, not something a script has to
              // discover in the DOM after the fact.
              className="border-0 rounded-lg"
              style={{ width: 325, height: 578, maxWidth: '100%' }}
              allow="autoplay; encrypted-media; picture-in-picture"
              allowFullScreen
              title={`Vidéo TikTok ${v.position + 1}`}
            />
          );
        })}
      </div>
    </section>
  );
};

export default ProductVideos;
