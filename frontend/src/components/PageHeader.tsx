import Link from 'next/link';

interface PageHeaderProps {
  title: string;
}

const PageHeader = ({ title }: PageHeaderProps) => {
  return (
    <div className="bg-[#f5f5f5] py-8">
      <div className="container mx-auto px-4 text-center">
        <p className="text-sm text-body mb-2">
          <Link href="/" className="hover:text-primary transition-colors">Accueil</Link>
          <span className="mx-2">/</span>
          <span>{title}</span>
        </p>
        <h1 className="text-[28px] font-bold text-foreground">{title}</h1>
      </div>
    </div>
  );
};

export default PageHeader;
