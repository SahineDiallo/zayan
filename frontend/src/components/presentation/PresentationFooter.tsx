// Fin de la page de présentation : le dernier appel (section sombre, grande
// spirale immobile) et le pied de page avec les contacts.

import Image from 'next/image';
import Spiral from '@/src/components/onboarding/Spiral';
import { SignupLink, WhatsAppLink } from '@/src/components/presentation/CtaLinks';
import {
  CONTACT_EMAIL, LEGAL_URL, MARKETPLACE_URL, SECTION_IDS, SUPPORT_PHONE_LABEL, SUPPORT_TEL, WHATSAPP_URL, ZAYAN_WHATSAPP_LABEL,
} from '@/src/lib/presentation';

const LINK_BASE = 'rounded-sm transition-colors focus-visible:outline-2 focus-visible:outline-zayan';
const FOOTER_LINK = `${LINK_BASE} text-neutral-600 hover:text-neutral-950`;

export default function PresentationFooter() {
  return (
    <>
      <section data-section="appel" className="relative isolate overflow-hidden bg-zayan-night bg-[radial-gradient(48rem_30rem_at_50%_110%,rgba(155,7,98,0.6),transparent)] px-5 pb-24 pt-16 text-center text-white md:pb-32 md:pt-20">
        <Spiral
          animate={false}
          className="absolute -right-40 -top-40 -z-10 h-[32rem] w-[32rem] text-white/10 md:-right-24 md:-top-48 md:h-[44rem] md:w-[44rem]"
        />
        <h2 className="text-balance mx-auto max-w-2xl text-3xl font-extrabold tracking-tight md:text-5xl">Prête à lancer votre boutique ?</h2>
        <p className="mx-auto mt-4 max-w-xl text-base text-white/80 md:text-lg">
          Répondez à quatre questions et votre site est en ligne. Une question avant ? Écrivez-nous sur WhatsApp.
        </p>
        <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <SignupLink tone="dark" />
          <WhatsAppLink tone="dark" />
        </div>
      </section>

      <footer className="border-t border-neutral-200 bg-white px-5 py-12 text-[15px]">
        <div className="mx-auto grid max-w-6xl gap-10 md:grid-cols-[1.4fr_1fr_1fr_1.4fr]">
          <div>
            <Image src="/ZAYAAN.png" alt="Zayan" width={112} height={29} className="h-6 w-auto" />
            <p className="mt-4 max-w-xs text-neutral-600">Le logiciel des boutiques de beauté, de mode et de bijoux au Sénégal.</p>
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
                WhatsApp :{' '}
                <a href={WHATSAPP_URL} target="_blank" rel="noopener noreferrer" className={`${LINK_BASE} font-medium text-zayan hover:text-zayan-dark`}>
                  {ZAYAN_WHATSAPP_LABEL}
                </a>
              </li>
              <li><a href={`mailto:${CONTACT_EMAIL}`} className={FOOTER_LINK}>{CONTACT_EMAIL}</a></li>
              <li className="text-neutral-600">
                Une panne ou une question technique ?{' '}
                <a href={SUPPORT_TEL} className={`${LINK_BASE} whitespace-nowrap font-medium text-neutral-950 hover:text-zayan`}>{SUPPORT_PHONE_LABEL}</a>
              </li>
            </ul>
          </div>
        </div>
        <div className="mx-auto mt-10 flex max-w-6xl flex-col gap-2 text-sm text-neutral-500 sm:flex-row sm:justify-between">
          <p>© {new Date().getFullYear()} Zayan</p>
          {/* Licence gratuite de Freepik : citation obligatoire (captures de la boutique de démonstration). */}
          <p>
            Photos des boutiques de démonstration :{' '}
            <a href="https://www.freepik.com" target="_blank" rel="noopener noreferrer" className={`${LINK_BASE} underline underline-offset-2 hover:text-neutral-950`}>Freepik</a>
            {' '}et{' '}
            <a href="https://unsplash.com" target="_blank" rel="noopener noreferrer" className={`${LINK_BASE} underline underline-offset-2 hover:text-neutral-950`}>Unsplash</a>
          </p>
        </div>
      </footer>
    </>
  );
}
