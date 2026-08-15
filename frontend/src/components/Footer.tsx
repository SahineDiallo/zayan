
import { Instagram, Facebook, Twitter } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';

const Footer = () => {
  const footerLinks = {
    boutique: [
      { name: 'Tous les produits', href: '/boutique' },
      { name: 'Coffrets', href: '/boutique/coffrets' },
      { name: 'Sérums', href: '/boutique/serums' },
      { name: 'Crèmes', href: '/boutique/cremes' },
    ],
    apropos: [
      { name: 'Notre histoire', href: '/histoire' },
      { name: 'Nos valeurs', href: '/valeurs' },
      { name: 'Ingrédients', href: '/ingredients' },
    ],
    compte: [
      { name: 'Mon compte', href: '/compte' },
      { name: 'Mes commandes', href: '/compte/commandes' },
      { name: 'Connexion', href: '/connexion' },
    ],
    aide: [
      { name: 'FAQ', href: '/faq' },
      { name: 'Livraison', href: '/livraison' },
      { name: 'Retours', href: '/retours' },
      { name: 'Nous contacter', href: '/contact' },
    ],
  };

  return (
    <footer className="bg-[#F2ECE0]">
      <div className="container mx-auto px-4 py-12 md:py-16">
        {/* Main Footer Content */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-8 mb-12">
          {/* Brand Column */}
          <div className="col-span-2 md:col-span-1">
            <Link href="/" className="font-serif text-2xl font-semibold mb-4 block">
              <Image
                src="/zayan_logo.png" 
                alt="Mixsoon Logo" 
                width={150} 
                height={48}
                className="object-contain"
                />
            </Link>
            <p className="text-sm text-muted-foreground mb-4">
              Soins naturels inspirés de la beauté coréenne. Des ingrédients purs pour une peau radieuse.
            </p>
            <div className="flex items-center gap-3">
              <a
                href="https://instagram.com"
                target="_blank"
                rel="noopener noreferrer"
                className="p-2 hover:bg-muted rounded-full transition-colors"
                aria-label="Instagram"
              >
                <Instagram className="w-5 h-5" />
              </a>
              <a
                href="https://facebook.com"
                target="_blank"
                rel="noopener noreferrer"
                className="p-2 hover:bg-muted rounded-full transition-colors"
                aria-label="Facebook"
              >
                <Facebook className="w-5 h-5" />
              </a>
              <a
                href="https://twitter.com"
                target="_blank"
                rel="noopener noreferrer"
                className="p-2 hover:bg-muted rounded-full transition-colors"
                aria-label="Twitter"
              >
                <Twitter className="w-5 h-5" />
              </a>
            </div>
          </div>

          {/* Links Columns */}
          <div>
            <h4 className="font-serif text-lg font-medium mb-4">Boutique</h4>
            <ul className="space-y-2">
              {footerLinks.boutique.map((link) => (
                <li key={link.name}>
                  <Link
                    href={link.href}
                    className="text-sm text-muted-foreground hover:text-foreground transition-colors"
                  >
                    {link.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h4 className="font-serif text-lg font-medium mb-4">À propos</h4>
            <ul className="space-y-2">
              {footerLinks.apropos.map((link) => (
                <li key={link.name}>
                  <Link
                    href={link.href}
                    className="text-sm text-muted-foreground hover:text-foreground transition-colors"
                  >
                    {link.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h4 className="font-serif text-lg font-medium mb-4">Compte</h4>
            <ul className="space-y-2">
              {footerLinks.compte.map((link) => (
                <li key={link.name}>
                  <Link
                    href={link.href}
                    className="text-sm text-muted-foreground hover:text-foreground transition-colors"
                  >
                    {link.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h4 className="font-serif text-lg font-medium mb-4">Aide</h4>
            <ul className="space-y-2">
              {footerLinks.aide.map((link) => (
                <li key={link.name}>
                  <Link
                    href={link.href}
                    className="text-sm text-muted-foreground hover:text-foreground transition-colors"
                  >
                    {link.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Bottom Bar */}
        <div className="pt-8 border-t border-border">
          <div className="flex flex-col md:flex-row items-center justify-between gap-4">
            <p className="text-sm text-muted-foreground">
              © 2024 mixsoon. Tous droits réservés.
            </p>
            <div className="flex items-center gap-6">
              <Link
                href="/mentions-legales"
                className="text-sm text-muted-foreground hover:text-foreground transition-colors"
              >
                Mentions légales
              </Link>
              <Link
                href="/confidentialite"
                className="text-sm text-muted-foreground hover:text-foreground transition-colors"
              >
                Confidentialité
              </Link>
              <Link
                href="/cgv"
                className="text-sm text-muted-foreground hover:text-foreground transition-colors"
              >
                CGV
              </Link>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
