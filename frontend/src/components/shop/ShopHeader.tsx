import Link from 'next/link';
import { ChevronRight } from 'lucide-react';

interface ShopHeaderProps {
  activeCategoryName?: string;
}

const ShopHeader = ({ activeCategoryName }: ShopHeaderProps) => {
  return (
    <div className="bg-[#f8f8f8] py-8 md:py-10">
      <div className="site-container px-4">
        <nav className="flex items-center gap-1.5 text-sm text-body mb-2">
          <Link href="/" className="hover:text-primary transition-colors">Accueil</Link>
          <ChevronRight className="w-3.5 h-3.5" />
          {activeCategoryName ? (
            <>
              <Link href="/boutique" className="hover:text-primary transition-colors">Boutique</Link>
              <ChevronRight className="w-3.5 h-3.5" />
              <span className="text-foreground">{activeCategoryName}</span>
            </>
          ) : (
            <span className="text-foreground">Boutique</span>
          )}
        </nav>
        <h1 className="text-3xl md:text-4xl font-bold text-foreground">
          {activeCategoryName ?? 'Boutique'}
        </h1>
      </div>
    </div>
  );
};

export default ShopHeader;
