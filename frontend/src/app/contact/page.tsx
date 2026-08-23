import { Mail, MapPin, Phone } from 'lucide-react';
import PageHeader from '@/src/components/PageHeader';

export const metadata = { title: 'Contact | Zayan' };

const CONTACT_PHONE = '+221 78 821 02 21';
const CONTACT_EMAIL = 'contact@zayan-sn.com';

const ContactPage = () => (
  <div className="min-h-screen bg-white">
    <PageHeader title="Contact" />
    <div className="site-container px-4 py-10 md:py-14">
      <div className="max-w-xl mx-auto text-center space-y-6">
        <p className="text-sm text-body">
          Une question sur une commande, un produit, ou vous souhaitez devenir vendeur sur Zayan ?
          Contactez-nous directement, nous répondons personnellement.
        </p>

        <div className="border border-[#e0e0e0] rounded-[5px] p-6 space-y-4 text-left">
          <a
            href={`tel:${CONTACT_PHONE.replace(/\s/g, '')}`}
            className="flex items-center gap-3 text-foreground hover:text-primary transition-colors"
          >
            <Phone className="w-5 h-5 shrink-0" />
            <span className="font-medium">{CONTACT_PHONE}</span>
          </a>
          <a
            href={`mailto:${CONTACT_EMAIL}`}
            className="flex items-center gap-3 text-foreground hover:text-primary transition-colors"
          >
            <Mail className="w-5 h-5 shrink-0" />
            <span className="font-medium">{CONTACT_EMAIL}</span>
          </a>
          <div className="flex items-center gap-3 text-foreground">
            <MapPin className="w-5 h-5 shrink-0" />
            <span className="font-medium">Dakar, Sénégal</span>
          </div>
        </div>
      </div>
    </div>
  </div>
);

export default ContactPage;
