import PageHeader from '@/src/components/PageHeader';

export const metadata = { title: 'Carrières | Zayan' };

const CarrieresPage = () => (
  <div className="min-h-screen bg-white">
    <PageHeader title="Carrières" />
    <div className="site-container px-4 py-16 text-center">
      <p className="text-sm text-body max-w-md mx-auto">
        Aucun poste ouvert pour le moment. Zayan grandit vite — revenez consulter cette page bientôt, ou
        écrivez-nous à contact@zayan-sn.com si vous souhaitez rejoindre l&apos;aventure.
      </p>
    </div>
  </div>
);

export default CarrieresPage;
