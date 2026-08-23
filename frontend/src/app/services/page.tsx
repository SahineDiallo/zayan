import Link from 'next/link';
import LegalPageLayout, { LegalSection } from '@/src/components/legal/LegalPageLayout';

export const metadata = { title: 'Services | Zayan' };

const links = [
  { href: '/livraison', label: 'Livraison', description: 'Zones couvertes, frais et délais.' },
  { href: '/paiements', label: 'Paiements', description: 'Moyens de paiement disponibles.' },
  { href: '/retours', label: 'Retours & échanges', description: 'Notre politique de retour sous 14 jours.' },
  { href: '/faq', label: 'FAQ', description: 'Réponses aux questions les plus fréquentes.' },
  { href: '/contact', label: 'Contact', description: 'Une question ? Écrivez-nous directement.' },
];

const ServicesPage = () => (
  <LegalPageLayout title="Services" intro="Ce que Zayan met à votre disposition pour bien acheter.">
    <LegalSection title="En un coup d'œil">
      <ul className="space-y-3">
        {links.map((link) => (
          <li key={link.href}>
            <Link href={link.href} className="text-primary font-semibold hover:underline">
              {link.label}
            </Link>
            <span className="text-body"> — {link.description}</span>
          </li>
        ))}
      </ul>
    </LegalSection>
  </LegalPageLayout>
);

export default ServicesPage;
