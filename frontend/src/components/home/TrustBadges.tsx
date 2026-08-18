import { CreditCard, Headset, RotateCcw, Truck } from 'lucide-react';

const badges = [
  { icon: Truck, title: 'Livraison Gratuite', subtitle: 'Livraison gratuite dès 50 000 FCFA' },
  { icon: RotateCcw, title: 'Politique de Retour', subtitle: 'Sous 30 jours pour un échange' },
  { icon: Headset, title: 'Support en Ligne', subtitle: '24h/24 et 7j/7' },
  { icon: CreditCard, title: 'Paiement Flexible', subtitle: 'Payez avec Wave ou à la livraison' },
];

const TrustBadges = () => {
  return (
    <section className="bg-white py-6 border-b border-[#eee]">
      <div className="container mx-auto px-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        {badges.map((badge) => (
          <div key={badge.title} className="flex items-center gap-3">
            <badge.icon className="w-8 h-8 text-primary shrink-0" strokeWidth={1.5} />
            <div>
              <h3 className="text-sm font-semibold text-foreground">{badge.title}</h3>
              <p className="text-xs text-body">{badge.subtitle}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
};

export default TrustBadges;
