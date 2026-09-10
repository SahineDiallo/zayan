'use client';

import { useState } from 'react';
import { Facebook, Instagram, Mail, MapPin, Phone } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';

const CONTACT_PHONE = '+221 78 169 57 04';
const CONTACT_EMAIL = 'contact@zayan-sn.com';

const SOCIAL_LINKS = {
  tiktok: 'https://www.tiktok.com/@zayan_sn',
  instagram: 'https://www.instagram.com/zayan_sn',
  facebook: 'https://www.facebook.com/profile.php?id=61587126665201',
};

const TikTokIcon = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
    <path d="M16.5 3c.3 2.1 1.5 3.9 3.5 4.4v3.1c-1.3.1-2.6-.2-3.8-.8v5.9c0 3.4-2.7 6.1-6.1 6.1S4 21 4 17.6c0-3.2 2.4-5.8 5.6-6.1v3.2c-1.4.3-2.4 1.5-2.4 2.9 0 1.6 1.3 2.9 2.9 2.9s2.9-1.3 2.9-2.9V3h1.6z" />
  </svg>
);

const footerLinks = {
  getToKnowUs: [
    { name: 'À propos', href: '/a-propos' },
    { name: 'Conditions & confidentialité', href: '/mentions-legales' },
    { name: 'Carrières', href: '/carrieres' },
    { name: 'Actualités & blog', href: '/blog' },
    { name: 'Contact', href: '/contact' },
  ],
  information: [
    { name: "Centre d'aide", href: '/faq' },
    { name: 'Donner un avis', href: '/contact' },
    { name: 'FAQ', href: '/faq' },
    { name: 'Guide des tailles', href: '/guide-tailles' },
    { name: 'Paiements', href: '/paiements' },
  ],
  ordersAndReturns: [
    { name: 'Suivre ma commande', href: '/compte/commandes' },
    { name: 'Livraison', href: '/livraison' },
    { name: 'Services', href: '/services' },
    { name: 'Retours', href: '/retours' },
    { name: 'Échanges', href: '/retours' },
  ],
};

const Footer = () => {
  const [email, setEmail] = useState('');
  const [subscribed, setSubscribed] = useState(false);

  const handleSubscribe = (e: React.FormEvent) => {
    e.preventDefault();
    setSubscribed(true);
  };

  return (
    <footer className="bg-foreground text-white">
      <div className="site-container px-4 py-12 grid grid-cols-1 md:grid-cols-5 gap-10">
        <div className="md:col-span-1">
          <Link href="/" className="inline-block bg-white px-3 py-1.5 rounded mb-4">
            <Image src="/zayan_logo.png" alt="Zayan" width={140} height={37} className="object-contain h-6 w-auto" />
          </Link>
          <p className="text-sm text-gray-400 mb-3 flex items-start gap-2">
            <MapPin className="w-4 h-4 mt-0.5 shrink-0" />
            Dakar, Sénégal
          </p>
          <a href={`tel:${CONTACT_PHONE.replace(/\s/g, '')}`} className="flex items-center gap-2 text-sm text-gray-400 mb-2 hover:text-white transition-colors">
            <Phone className="w-4 h-4 shrink-0" />
            {CONTACT_PHONE}
          </a>
          <a href={`mailto:${CONTACT_EMAIL}`} className="flex items-center gap-2 text-sm text-gray-400 hover:text-white transition-colors">
            <Mail className="w-4 h-4 shrink-0" />
            {CONTACT_EMAIL}
          </a>
        </div>

        <div>
          <h4 className="text-sm font-bold mb-4">En savoir plus</h4>
          <ul className="space-y-2.5">
            {footerLinks.getToKnowUs.map((link) => (
              <li key={link.name}>
                <Link href={link.href} className="text-sm text-gray-400 hover:text-white transition-colors">{link.name}</Link>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h4 className="text-sm font-bold mb-4">Informations</h4>
          <ul className="space-y-2.5">
            {footerLinks.information.map((link) => (
              <li key={link.name}>
                <Link href={link.href} className="text-sm text-gray-400 hover:text-white transition-colors">{link.name}</Link>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h4 className="text-sm font-bold mb-4">Commandes &amp; Retours</h4>
          <ul className="space-y-2.5">
            {footerLinks.ordersAndReturns.map((link) => (
              <li key={link.name}>
                <Link href={link.href} className="text-sm text-gray-400 hover:text-white transition-colors">{link.name}</Link>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h4 className="text-sm font-bold mb-4">Restons en contact</h4>
          {subscribed ? (
            <p className="text-sm text-gray-400 mb-4">Merci pour votre inscription !</p>
          ) : (
            <form onSubmit={handleSubscribe} className="flex mb-4">
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Votre adresse e-mail"
                className="flex-1 min-w-0 px-3 py-2.5 text-sm text-foreground outline-none rounded-l-md"
              />
              <button type="submit" aria-label="S'abonner" className="bg-white hover:bg-gray-200 transition-colors px-4 rounded-r-md text-foreground font-semibold">
                →
              </button>
            </form>
          )}
          <div className="flex items-center gap-3">
            <a href={SOCIAL_LINKS.instagram} target="_blank" rel="noopener noreferrer" aria-label="Instagram" className="text-gray-400 hover:text-white transition-colors">
              <Instagram className="w-4 h-4" />
            </a>
            <a href={SOCIAL_LINKS.tiktok} target="_blank" rel="noopener noreferrer" aria-label="TikTok" className="text-gray-400 hover:text-white transition-colors">
              <TikTokIcon className="w-4 h-4" />
            </a>
            <a href={SOCIAL_LINKS.facebook} target="_blank" rel="noopener noreferrer" aria-label="Facebook" className="text-gray-400 hover:text-white transition-colors">
              <Facebook className="w-4 h-4" />
            </a>
          </div>
        </div>
      </div>

      <div className="border-t border-white/10">
        <div className="site-container px-4 py-4 flex flex-col sm:flex-row items-center justify-between gap-3">
          <p className="text-xs text-gray-400">© {new Date().getFullYear()} Zayan. Tous droits réservés.</p>
          <p className="text-xs text-gray-400">Paiement sécurisé via Wave</p>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
