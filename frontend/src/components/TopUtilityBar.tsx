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
          Jusqu&apos;à 10% de réduction avec le code &quot;GET20OFF&quot;
        </p>
        <a href="tel:+221788210221" className="hidden lg:block whitespace-nowrap hover:underline">
          Besoin d&apos;aide ? +221 78 821 02 21
        </a>
      </div>
    </div>
  );
};

export default TopUtilityBar;
