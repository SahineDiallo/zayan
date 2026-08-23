import PageHeader from '@/src/components/PageHeader';

export const metadata = { title: 'Suivre ma commande | Zayan' };

const SuivreCommandePage = () => (
  <div className="min-h-screen bg-white">
    <PageHeader title="Suivre ma commande" />
    <div className="site-container px-4 py-16 text-center">
      <p className="text-sm text-body max-w-md mx-auto">
        Le suivi de commande en ligne arrive bientôt. En attendant, contactez-nous avec votre numéro de
        commande au +221 78 821 02 21 ou à contact@zayan-sn.com et nous vous donnerons son statut directement.
      </p>
    </div>
  </div>
);

export default SuivreCommandePage;
