import PageHeader from '@/src/components/PageHeader';

export const metadata = { title: 'Actualités & blog | Zayan' };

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
