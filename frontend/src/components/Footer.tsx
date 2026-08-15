import { Facebook, Instagram, Mail, MapPin, Phone } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';

const CONTACT_PHONE = '+221 78 821 02 21';
const CONTACT_EMAIL = 'contact@zayan-sn.com';

const footerLinks = {
  getToKnowUs: [
    { name: 'About Us', href: '/a-propos' },
    { name: 'Term & Policy', href: '/mentions-legales' },
    { name: 'Careers', href: '/carrieres' },
    { name: 'News & Blog', href: '/blog' },
    { name: 'Contact Us', href: '/contact' },
  ],
  information: [
    { name: 'Help Center', href: '/faq' },
    { name: 'Feedback', href: '/contact' },
    { name: 'FAQs', href: '/faq' },
    { name: 'Size Guide', href: '/guide-tailles' },
    { name: 'Payments', href: '/paiements' },
  ],
  ordersAndReturns: [
    { name: 'Track Order', href: '/compte/commandes' },
    { name: 'Delivery', href: '/livraison' },
    { name: 'Services', href: '/services' },
    { name: 'Returns', href: '/retours' },
    { name: 'Exchange', href: '/retours' },
  ],
};

const Footer = () => {
  return (
    <footer className="bg-white">
      <div className="border-t border-[#eee]">
        <div className="container mx-auto px-4 py-12 grid grid-cols-1 md:grid-cols-5 gap-10">
          <div className="md:col-span-1">
            <Link href="/" className="block mb-4">
              <Image src="/zayan_logo.png" alt="Zayan" width={140} height={37} className="object-contain h-8 w-auto" />
            </Link>
            <p className="text-sm text-body mb-1 flex items-start gap-2">
              <MapPin className="w-4 h-4 mt-0.5 shrink-0" />
              Dakar, Sénégal
            </p>
            <div className="flex items-center gap-3 mt-4">
              <a href="https://facebook.com" target="_blank" rel="noopener noreferrer" aria-label="Facebook" className="p-2 border border-[#eee] rounded-full hover:bg-[#f5f5f5] transition-colors">
                <Facebook className="w-4 h-4" />
              </a>
              <a href="https://instagram.com" target="_blank" rel="noopener noreferrer" aria-label="Instagram" className="p-2 border border-[#eee] rounded-full hover:bg-[#f5f5f5] transition-colors">
                <Instagram className="w-4 h-4" />
              </a>
            </div>
          </div>

          <div>
            <h4 className="text-sm font-bold text-foreground mb-4">Need help?</h4>
            <a href={`tel:${CONTACT_PHONE.replace(/\s/g, '')}`} className="flex items-center gap-2 text-sm font-semibold text-foreground mb-3">
              <Phone className="w-4 h-4 text-primary" />
              {CONTACT_PHONE}
            </a>
            <p className="text-sm text-body mb-3">
              Lundi – Vendredi: 9:00–20:00<br />
              Samedi: 11:00–15:00
            </p>
            <a href={`mailto:${CONTACT_EMAIL}`} className="flex items-center gap-2 text-sm text-body pt-3 border-t border-[#eee]">
              <Mail className="w-4 h-4" />
              {CONTACT_EMAIL}
            </a>
          </div>

          <div>
            <h4 className="text-sm font-bold text-foreground mb-4">Get to know Us</h4>
            <ul className="space-y-2.5">
              {footerLinks.getToKnowUs.map((link) => (
                <li key={link.name}>
                  <Link href={link.href} className="text-sm text-body hover:text-primary transition-colors">{link.name}</Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h4 className="text-sm font-bold text-foreground mb-4">Information</h4>
            <ul className="space-y-2.5">
              {footerLinks.information.map((link) => (
                <li key={link.name}>
                  <Link href={link.href} className="text-sm text-body hover:text-primary transition-colors">{link.name}</Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h4 className="text-sm font-bold text-foreground mb-4">Orders &amp; Returns</h4>
            <ul className="space-y-2.5">
              {footerLinks.ordersAndReturns.map((link) => (
                <li key={link.name}>
                  <Link href={link.href} className="text-sm text-body hover:text-primary transition-colors">{link.name}</Link>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      <div className="bg-[#f8f8f8] border-t border-[#eee]">
        <div className="container mx-auto px-4 py-4 flex flex-col sm:flex-row items-center justify-between gap-3">
          <p className="text-xs text-body">© {new Date().getFullYear()} Zayan. Tous droits réservés.</p>
          <p className="text-xs text-body">Paiement sécurisé via Wave</p>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
