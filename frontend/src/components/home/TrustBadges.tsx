import { CreditCard, Headset, RotateCcw, Truck } from 'lucide-react';

const badges = [
  { icon: Truck, title: 'Free Shipping', subtitle: 'Free Shipping for orders 50 000 FCFA' },
  { icon: RotateCcw, title: 'Returns Policy', subtitle: 'Within 30 days for an exchange' },
  { icon: Headset, title: 'Online Support', subtitle: '24 hours a day, 7 days a week' },
  { icon: CreditCard, title: 'Flexible Payment', subtitle: 'Pay with Wave or on delivery' },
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
