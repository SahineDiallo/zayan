import { CreditCard, Headset, RotateCcw, Truck } from 'lucide-react';

const badges = [
  { icon: Truck, title: 'Livraison Gratuite', subtitle: 'Livraison gratuite dès 50 000 FCFA' },
  { icon: RotateCcw, title: 'Politique de Retour', subtitle: 'Sous 30 jours pour un échange' },
  { icon: Headset, title: 'Support en Ligne', subtitle: '24h/24 et 7j/7' },
  { icon: CreditCard, title: 'Paiement Flexible', subtitle: 'Payez avec Wave ou à la livraison' },
];

const TrustBadges = () => {
  return (
    <section className="bg-white pt-8 pb-6 sm:py-6 border-b border-[#eee]">
      <div className="site-container px-4 flex overflow-x-auto pb-3 -mb-3 sm:pb-0 sm:mb-0 gap-6 sm:grid sm:grid-cols-2 sm:overflow-visible lg:grid-cols-4">
        {badges.map((badge) => (
          <div key={badge.title} className="flex items-center gap-3 shrink-0 min-w-[240px] sm:min-w-0 sm:shrink">
            <badge.icon className="w-8 h-8 text-primary shrink-0" strokeWidth={1.5} />
            <div>
              <h3 className="text-base font-semibold text-foreground">{badge.title}</h3>
              <p className="text-sm text-body mt-1">{badge.subtitle}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
};

export default TrustBadges;
