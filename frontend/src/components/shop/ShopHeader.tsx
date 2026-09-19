import Image from 'next/image';
import Link from 'next/link';
import { ChevronRight } from 'lucide-react';

interface ShopHeaderProps {
  activeCategoryName?: string;
}

const ShopHeader = ({ activeCategoryName }: ShopHeaderProps) => {
  return (
    <div className="relative h-[160px] md:h-[220px] flex items-center overflow-hidden bg-[#f8f8f8]">
      <Image src="/hero/page-banner.jpg" alt="" fill priority className="object-cover" />
      <div className="absolute inset-0 bg-black/35" />
      <div className="relative z-10 site-container px-4">
        <nav className="flex items-center gap-1.5 text-sm text-white/85 mb-2">
          <Link href="/" className="hover:text-white transition-colors">Accueil</Link>
          <ChevronRight className="w-3.5 h-3.5" />
          {activeCategoryName ? (
            <>
              <Link href="/boutique" className="hover:text-white transition-colors">Boutique</Link>
              <ChevronRight className="w-3.5 h-3.5" />
              <span className="text-white">{activeCategoryName}</span>
            </>
          ) : (
            <span className="text-white">Boutique</span>
          )}
        </nav>
        <h1 className="text-3xl md:text-4xl font-bold text-white">
          {activeCategoryName ?? 'Boutique'}
        </h1>
      </div>
    </div>
  );
};

export default ShopHeader;
