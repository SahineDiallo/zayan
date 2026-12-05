// Fin de la page de présentation : le dernier appel (section sombre) et le
// pied de page avec les contacts.

import Image from 'next/image';
import { SignupLink, WhatsAppLink } from '@/src/components/presentation/CtaLinks';
import {
  CONTACT_EMAIL, LEGAL_URL, MARKETPLACE_URL, SECTION_IDS, SUPPORT_PHONE_LABEL, SUPPORT_TEL, WHATSAPP_URL, ZAYAN_WHATSAPP_LABEL,
} from '@/src/lib/presentation';

const LINK_BASE = 'rounded-sm transition-colors focus-visible:outline-2 focus-visible:outline-zayan';
const FOOTER_LINK = `${LINK_BASE} text-neutral-600 hover:text-neutral-950`;

export default function PresentationFooter() {
  return (
    <>
      <section className="bg-gradient-to-br from-zayan-night via-zayan-dark to-zayan px-5 py-20 text-center text-white md:py-28">
        <h2 className="text-balance mx-auto max-w-2xl text-3xl font-extrabold tracking-tight md:text-5xl">Prête à lancer votre boutique ?</h2>
        <p className="mx-auto mt-4 max-w-xl text-base text-white/80 md:text-lg">
          Créez-la en quelques minutes, ou posez-nous vos questions sur WhatsApp.
        </p>
        <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <SignupLink tone="dark" />
          <WhatsAppLink tone="dark" />
        </div>
      </section>

      <footer className="border-t border-neutral-200 bg-white px-5 py-12 text-[15px]">
        <div className="mx-auto grid max-w-6xl gap-10 md:grid-cols-[1.4fr_1fr_1fr_1.4fr]">
          <div>
            <Image src="/zayan_logo.png" alt="Zayan" width={112} height={28} className="h-6 w-auto" />
            <p className="mt-4 max-w-xs text-neutral-600">Le logiciel des boutiques de beauté au Sénégal.</p>
          </div>
          <div>
            <h2 className="text-balance text-sm font-semibold text-neutral-950">Produit</h2>
            <ul className="mt-3 space-y-2">
              <li><a href={`#${SECTION_IDS.features}`} className={FOOTER_LINK}>Fonctionnalités</a></li>
              <li><a href={`#${SECTION_IDS.assistant}`} className={FOOTER_LINK}>Assistant WhatsApp</a></li>
              <li><a href={`#${SECTION_IDS.pricing}`} className={FOOTER_LINK}>Tarifs</a></li>
            </ul>
          </div>
          <div>
            <h2 className="text-balance text-sm font-semibold text-neutral-950">Zayan</h2>
            <ul className="mt-3 space-y-2">
              <li><a href={MARKETPLACE_URL} className={FOOTER_LINK}>Marketplace</a></li>
              <li><a href={LEGAL_URL} className={FOOTER_LINK}>Mentions légales</a></li>
            </ul>
          </div>
          <div>
            <h2 className="text-balance text-sm font-semibold text-neutral-950">Contact</h2>
            <ul className="mt-3 space-y-2">
              <li>
                WhatsApp :{' '}
                <a href={WHATSAPP_URL} target="_blank" rel="noopener noreferrer" className={`${LINK_BASE} font-medium text-zayan hover:text-zayan-dark`}>
                  {ZAYAN_WHATSAPP_LABEL}
                </a>
              </li>
              <li><a href={`mailto:${CONTACT_EMAIL}`} className={FOOTER_LINK}>{CONTACT_EMAIL}</a></li>
              <li className="text-neutral-600">
                Une panne ou une question technique ?{' '}
                <a href={SUPPORT_TEL} className={`${LINK_BASE} font-medium text-neutral-950 hover:text-zayan`}>{SUPPORT_PHONE_LABEL}</a>
              </li>
            </ul>
          </div>
        </div>
        <p className="mx-auto mt-10 max-w-6xl text-sm text-neutral-500">© {new Date().getFullYear()} Zayan</p>
      </footer>
    </>
  );
}
