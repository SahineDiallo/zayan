import Link from 'next/link';

const TopUtilityBar = () => {
  return (
    <div className="bg-primary text-white text-xs">
      <div className="container mx-auto px-4 h-9 flex items-center justify-between gap-4">
        <ul className="hidden md:flex items-center gap-5">
          <li><Link href="/devenir-vendeur" className="font-semibold hover:underline">Devenir vendeur</Link></li>
          <li><Link href="/a-propos" className="hover:underline">À propos</Link></li>
          <li><Link href="/blog" className="hover:underline">Blog</Link></li>
          <li><Link href="/contact" className="hover:underline">Contact</Link></li>
          <li><Link href="/faq" className="hover:underline">FAQ</Link></li>
        </ul>
        <p className="flex-1 md:flex-none text-center whitespace-nowrap overflow-hidden text-ellipsis">
          Save up to 10% on all Products with &quot;GET20OFF&quot; code
        </p>
        <p className="hidden lg:block whitespace-nowrap">Free Shipping on orders over 50 000 FCFA!</p>
      </div>
    </div>
  );
};

export default TopUtilityBar;
