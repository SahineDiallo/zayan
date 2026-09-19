import Image from 'next/image';
import Link from 'next/link';

interface PageHeaderProps {
  title: string;
}

const PageHeader = ({ title }: PageHeaderProps) => {
  return (
    <div className="relative h-[160px] md:h-[220px] flex items-center overflow-hidden bg-[#f5f5f5]">
      <Image src="/hero/page-banner.jpg" alt="" fill priority className="object-cover" />
      <div className="absolute inset-0 bg-black/35" />
      <div className="relative z-10 container mx-auto px-4 text-center">
        <p className="text-sm text-white/85 mb-2">
          <Link href="/" className="hover:text-white transition-colors">Accueil</Link>
          <span className="mx-2">/</span>
          <span>{title}</span>
        </p>
        <h1 className="text-[28px] font-bold text-white">{title}</h1>
      </div>
    </div>
  );
};

export default PageHeader;
