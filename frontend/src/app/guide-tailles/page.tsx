import PageHeader from '@/src/components/PageHeader';

export const metadata = { title: 'Guide des tailles | Zayan' };

const GuideTaillesPage = () => (
  <div className="min-h-screen bg-white">
    <PageHeader title="Guide des tailles" />
    <div className="site-container px-4 py-16 text-center">
      <p className="text-sm text-body max-w-md mx-auto">
        Zayan est une boutique de produits cosmétiques — pas de tailles vestimentaires ici. Le format ou
        volume de chaque produit (par exemple 250 ml, 500 ml) est indiqué directement sur sa fiche produit.
        Pour toute question sur un format précis, contactez-nous à contact@zayan-sn.com.
      </p>
    </div>
  </div>
);

export default GuideTaillesPage;
