import type { Metadata } from 'next';
import PageHeader from '@/src/components/PageHeader';

// Blog pas encore écrit : pas d'indexation (ni dans le plan du site) tant
// que la page n'a pas d'articles ; retirer robots quand elle en aura.
export const metadata: Metadata = {
  title: 'Actualités & blog | Zayan',
  robots: { index: false, follow: true },
};

const BlogPage = () => (
  <div className="min-h-screen bg-white">
    <PageHeader title="Actualités & blog" />
    <div className="site-container px-4 py-16 text-center">
      <p className="text-sm text-body max-w-md mx-auto">
        Notre blog beauté arrive bientôt — conseils, nouveautés et coulisses de nos vendeurs. Revenez
        prochainement.
      </p>
    </div>
  </div>
);

export default BlogPage;
