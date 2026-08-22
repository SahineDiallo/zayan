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

  if (withIds.length === 0) return null;

  return (
    <section className="border-t border-[#eee] py-10 md:py-14">
      <h2 className="site-container px-4 text-2xl md:text-3xl font-bold text-foreground mb-6">Vidéos</h2>

      {/* Desktop / tablet: a wrapped row of fixed-size players */}
      <div className="hidden md:flex site-container px-4 flex-wrap justify-center gap-6">
        {withIds.map(({ video, videoId }) => (
          <iframe
            key={video.pkId}
            src={`https://www.tiktok.com/embed/v2/${videoId}?autoplay=1&muted=1`}
            // scrolling="no" is what actually hides the caption/action-bar
            // area below the video: the iframe's own document is taller than
            // its visible box, and without this a viewer can scroll inside
            // the embed (mouse wheel while hovering it) to reveal it.
            scrolling="no"
            className="border-0 rounded-lg"
            style={{ width: 325, height: 578, maxWidth: '100%' }}
            allow="autoplay; encrypted-media; picture-in-picture"
            allowFullScreen
            title={`Vidéo TikTok ${video.position + 1}`}
          />
        ))}
      </div>

      {/* Mobile: TikTok-style vertical snap-scroll — one full-bleed video per
          screen, swipe up/down between them, matching the native TikTok feed
          interaction instead of a side-scrolling row. */}
      <div className="md:hidden h-[75vh] overflow-y-auto snap-y snap-mandatory scroll-smooth [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {withIds.map(({ video, videoId }) => (
          <div
            key={video.pkId}
            className="h-full w-full flex items-center justify-center snap-start snap-always px-4"
          >
            <iframe
              src={`https://www.tiktok.com/embed/v2/${videoId}?autoplay=1&muted=1`}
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
