'use client';

import { useState, useRef, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Play, ChevronUp, ChevronDown, Star, Volume2, VolumeX } from 'lucide-react';
import { useIsMobile } from '../hooks/use-mobile';

interface VideoResult {
  id: string;
  videoUrl: string;
  posterUrl: string;
  userName: string;
  productName: string;
  rating: number;
  discount: string;
}

const mockVideos: VideoResult[] = [
  { id: '1', videoUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4', posterUrl: '/placeholder-product.jpg', userName: '@marie_skincare', productName: 'Sérum Soja Fermenté', rating: 5, discount: '-15%' },
  { id: '2', videoUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4', posterUrl: '/placeholder-product.jpg', userName: '@beauty_claire', productName: 'Crème Centella', rating: 5, discount: '-20%' },
  { id: '3', videoUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerFun.mp4', posterUrl: '/placeholder-product.jpg', userName: '@sophie_glow', productName: 'Essence Galactomyces', rating: 4, discount: '-10%' },
  { id: '4', videoUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4', posterUrl: '/placeholder-product.jpg', userName: '@k_skin', productName: 'Tonique Bifida', rating: 5, discount: '-5%' },
  { id: '5', videoUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4', posterUrl: '/placeholder-product.jpg', userName: '@aiko_beauty', productName: 'Huile Nettoyante', rating: 4, discount: '-12%' },
];

const RealResultsSection = () => {
  const isMobile = useIsMobile();
  
  const [activeId, setActiveId] = useState<string | null>(mockVideos[0].id);
  const [isMuted, setIsMuted] = useState<boolean>(true);
  const [currentIndex, setCurrentIndex] = useState(0);
  
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRefs = useRef<{ [key: string]: HTMLVideoElement | null }>({});

  // Logic to Scroll Active Video to Center (Desktop)
  useEffect(() => {
    if (!isMobile && containerRef.current && activeId) {
      const container = containerRef.current;
      const activeCard = Array.from(container.children).find(
        (child) => child.getAttribute('data-id') === activeId
      ) as HTMLDivElement;
      
      if (activeCard) {
        const centerOffset = activeCard.offsetLeft - (container.offsetWidth / 2) + (activeCard.offsetWidth / 2);
        container.scrollTo({
          left: centerOffset,
          behavior: 'smooth'
        });
      }
    }
  }, [activeId, isMobile]);

  // Mobile: TikTok-style snap scroll
  useEffect(() => {
    if (!isMobile || !containerRef.current) return;

    const container = containerRef.current;
    const handleScroll = () => {
      const scrollTop = container.scrollTop;
      const itemHeight = container.clientHeight;
      const newIndex = Math.round(scrollTop / itemHeight);
      if (newIndex !== currentIndex) {
        setCurrentIndex(newIndex);
        if (mockVideos[newIndex]) setActiveId(mockVideos[newIndex].id);
      }
    };

    container.addEventListener('scroll', handleScroll);
    return () => container.removeEventListener('scroll', handleScroll);
  }, [isMobile, currentIndex]);

  const scrollToIndex = (index: number) => {
    if (containerRef.current) {
      const itemHeight = containerRef.current.clientHeight;
      containerRef.current.scrollTo({
        top: index * itemHeight,
        behavior: 'smooth',
      });
    }
  };

  const handleActivate = (id: string) => {
    if (!isMobile) {
      setActiveId(id);
    }
  };

  const toggleSound = () => {
    const newMuted = !isMuted;
    setIsMuted(newMuted);
    const activeVideo = videoRefs.current[activeId!];
    if (activeVideo) {
      activeVideo.muted = newMuted;
    }
  };

  return (
    <section className="relative py-12 md:py-20 bg-secondary w-full overflow-hidden">
      
      {/* Header */}
      <div className="container mx-auto px-4 mb-8">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          className="text-center"
        >
          <h2 className="md:text-4xl lg:text-5xl font-medium mb-4">Résultats Réels</h2>
          <p className="text-body max-w-2xl mx-auto text-lg font-light">
            Découvrez les transformations de notre communauté avec nos produits.
          </p>
        </motion.div>
      </div>

      {/* Desktop View */}
      {!isMobile && (
        <div 
          ref={containerRef}
          className="w-full flex overflow-x-auto no-scrollbar px-0 items-center h-[65vh] md:h-[75vh] gap-4"
        >
          {mockVideos.map((video, index) => (
            <motion.div
              key={video.id}
              layout
              data-id={video.id}
              className={`shrink-0 relative rounded-2xl overflow-hidden bg-foreground cursor-pointer transition-all duration-500 ease-in-out shadow-xl
                ${activeId === video.id ? 'w-[45vw] md:w-[30vw] h-[75vh] z-10' : 'w-[35vw] md:w-[25vw] h-[60vh] opacity-60 grayscale-30 hover:opacity-100'}
              `}
              onClick={() => handleActivate(video.id)}
            >
              <video
                src={video.videoUrl}
                poster={video.posterUrl}
                className="w-full h-full object-cover"
                loop
                playsInline
                muted={isMuted}
                ref={(el) => {
                  videoRefs.current[video.id] = el;
                  if (el) {
                    if (activeId === video.id) el.play().catch(() => {});
                    else el.pause();
                  }
                }}
              />

              {activeId !== video.id && (
                <div className="absolute inset-0 flex items-center justify-center bg-foreground/10 pointer-events-none">
                  <div className="w-12 h-12 rounded-full bg-background/90 flex items-center justify-center backdrop-blur-md">
                    <Play className="w-5 h-5 text-foreground ml-0.5" />
                  </div>
                </div>
              )}

              {activeId === video.id && (
                <button 
                  onClick={(e) => { e.stopPropagation(); toggleSound(); }}
                  className="absolute top-4 right-4 z-20 w-8 h-8 rounded-full bg-background/90 backdrop-blur text-foreground flex items-center justify-center hover:bg-white transition-all shadow-lg"
                >
                  {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                </button>
              )}

              <div className="absolute top-4 left-4 flex items-start pointer-events-none">
                <span className="bg-primary text-primary-foreground px-3 py-1 rounded-full text-xs font-medium shadow-md">
                  Zayana
                </span>
              </div>

              <div className="absolute bottom-0 left-0 right-0 p-4 bg-linear-to-t from-foreground/90 via-foreground/40 to-transparent pointer-events-none">
                <p className="text-background text-sm font-medium mb-1">{video.userName}</p>
                <p className="text-background/80 text-xs">{video.productName}</p>
                <div className="flex items-center gap-0.5 mt-2">
                  {[...Array(5)].map((_, i) => (
                    <Star key={i} className={`w-3 h-3 ${i < video.rating ? 'fill-accent text-accent' : 'text-background/50'}`} />
                  ))}
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      )}

      {/* Mobile View - New Layout: Video Top, Info Bottom */}
      {isMobile && (
        <div className="relative w-full h-screen flex flex-col md:hidden">
          
          {/* Top: Video Scroller */}
          <div
            ref={containerRef}
            className="h-[70vh] overflow-y-scroll snap-y snap-mandatory no-scrollbar relative bg-black"
          >
            {mockVideos.map((video, index) => (
              <div key={video.id} className="h-full w-full relative shrink-0 snap-start">
                <video
                  src={video.videoUrl}
                  poster={video.posterUrl}
                  className="w-full h-full object-cover"
                  loop
                  playsInline
                  muted={isMuted}
                  ref={(el) => {
                    videoRefs.current[video.id] = el;
                    if (el) {
                      if (currentIndex === index) el.play().catch(() => {});
                      else el.pause();
                    }
                  }}
                />

                 {/* Sound Toggle Mobile */}
                 {currentIndex === index && (
                    <button 
                      onClick={toggleSound}
                      className="absolute top-4 right-4 z-20 w-10 h-10 rounded-full bg-white/20 backdrop-blur text-white flex items-center justify-center hover:bg-white/30 transition-all shadow-lg"
                    >
                      {isMuted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
                    </button>
                  )}

                {/* Play/Pause Toggle (Center) */}
                 <div 
                    onClick={() => { if (currentIndex === index) { /* Stop logic if needed */ } }}
                    className="absolute inset-0 flex items-center justify-center pointer-events-none" 
                 />
              </div>
            ))}
          </div>

          {/* Bottom: Product Info (Static, updates based on index) */}
          <div className="flex-1 bg-background relative z-20 rounded-t-3xl -mt-4 overflow-y-auto px-6 py-6 shadow-[0_-10px_40px_rgba(0,0,0,0.1)]">
            <motion.div
              key={currentIndex} // Animate when index changes
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3 }}
            >
              <div className="flex items-start justify-between mb-4">
                <div>
                  <p className="text-2xl font-bold text-foreground">{mockVideos[currentIndex].productName}</p>
                  <p className="text-sm text-muted-foreground">by {mockVideos[currentIndex].userName}</p>
                </div>
                <span className="bg-accent text-accent-foreground px-3 py-1 rounded-lg text-sm font-bold">
                  {mockVideos[currentIndex].discount}
                </span>
              </div>

              <div className="flex items-center gap-1 mb-6">
                {[...Array(5)].map((_, i) => (
                  <Star key={i} className={`w-5 h-5 ${i < mockVideos[currentIndex].rating ? 'fill-accent text-accent' : 'text-gray-300'}`} />
                ))}
              </div>

              <div className="space-y-3">
                <button className="w-full bg-primary text-primary-foreground py-4 rounded-xl font-semibold hover:bg-primary/90 transition-colors">
                  Ajouter au panier
                </button>
                <button className="w-full bg-secondary text-foreground py-4 rounded-xl font-semibold hover:bg-secondary/80 transition-colors border border-border">
                  Voir les détails
                </button>
              </div>
            </motion.div>
          </div>

          {/* Navigation Dots - Updated position relative to Video area */}
          <div className="absolute right-4 top-[35vh] flex flex-col items-center gap-3 pointer-events-none z-50">
            <button onClick={() => scrollToIndex(Math.max(0, currentIndex - 1))} className="pointer-events-auto w-10 h-10 rounded-full bg-white/20 backdrop-blur flex items-center justify-center text-white shadow-lg">
              <ChevronUp className="w-5 h-5" />
            </button>
            
            {/* Progress Line Dots */}
            {mockVideos.map((_, index) => (
              <button 
                key={index} 
                onClick={() => scrollToIndex(index)} 
                className={`pointer-events-auto transition-all rounded-full
                  ${currentIndex === index 
                    ? 'w-10 h-0.75 bg-[#000000]' // ✅ FIX: Raw Hex Black + Increased Width for Active
                    : 'w-4 h-0.75 bg-gray-400' // ✅ Slightly Darker Gray for contrast
                  }`} 
              />
            ))}
            
            <button onClick={() => scrollToIndex(Math.min(mockVideos.length - 1, currentIndex + 1))} className="pointer-events-auto w-10 h-10 rounded-full bg-white/20 backdrop-blur flex items-center justify-center text-white shadow-lg">
              <ChevronDown className="w-5 h-5" />
            </button>
          </div>
        </div>
      )}
    </section>
  );
};

export default RealResultsSection;