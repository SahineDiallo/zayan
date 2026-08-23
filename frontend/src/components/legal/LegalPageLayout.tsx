import PageHeader from '@/src/components/PageHeader';

interface LegalPageLayoutProps {
  title: string;
  intro?: string;
  updatedAt?: string;
  children: React.ReactNode;
}

const LegalPageLayout = ({ title, intro, updatedAt, children }: LegalPageLayoutProps) => (
  <div className="min-h-screen bg-white">
    <PageHeader title={title} />
    <div className="site-container px-4 py-10 md:py-14">
      <div className="max-w-3xl mx-auto space-y-8">
        {updatedAt && <p className="text-xs text-body">Dernière mise à jour : {updatedAt}</p>}
        {intro && <p className="text-sm text-body leading-relaxed">{intro}</p>}
        {children}
      </div>
    </div>
  </div>
);

export const LegalSection = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section>
    <h2 className="text-lg font-bold text-foreground mb-2">{title}</h2>
    <div className="text-sm text-body leading-relaxed space-y-3">{children}</div>
  </section>
);

export default LegalPageLayout;
