// Fin de la page de présentation : le dernier appel (vitrine prune) et le pied
// de page avec les contacts.

import Image from 'next/image';
import { SignupLink, WhatsAppLink } from '@/src/components/presentation/CtaLinks';
import FestiveConfetti from '@/src/components/presentation/FestiveConfetti';
import { PRUNE_DOTS, VITRINE } from '@/src/components/presentation/vitrine';
import type { FestiveMoment } from '@/src/lib/fetes/noel';
import {
  CONTACT_EMAIL, DEMO_URL, LEGAL_URL, MARKETPLACE_URL, SECTION_IDS, SUPPORT_PHONE_LABEL, SUPPORT_TEL, WHATSAPP_URL, ZAYAN_WHATSAPP_LABEL,
} from '@/src/lib/presentation';
import { MARKETPLACE_PUBLIC } from '@/src/lib/shopUrl';

const LINK_BASE = 'rounded-sm transition-colors focus-visible:outline-2 focus-visible:outline-zayan';
const FOOTER_LINK = `${LINK_BASE} text-ink-soft hover:text-zayan-night`;

function appealTitle(fete: FestiveMoment | null): string {
  if (fete?.phase === 'noel') return 'Et si vous lanciez votre boutique avant les fêtes ?';
  if (fete?.phase === 'nouvel-an') return `Et si vous lanciez votre boutique en ${fete.year} ?`;
  return 'Et si vous lanciez votre boutique ?';
}

/**
 * `home` : comme pour PresentationNav, l'accueil que suivent les ancres sur une page de module.
 * `fete` : pendant les fêtes (lib/fetes/noel), le dernier appel en parle et des
 * confettis y éclatent une fois.
 */
export default function PresentationFooter({ home = '', fete = null }: { home?: string; fete?: FestiveMoment | null }) {
  return (
    <>
      <section data-section="appel" className={`relative isolate mt-3 overflow-hidden px-5 pb-20 pt-16 text-center sm:mt-4 md:pb-28 md:pt-20 ${VITRINE} ${PRUNE_DOTS}`}>
        {fete && <FestiveConfetti />}
        <h2 className="font-display text-balance mx-auto max-w-2xl text-[2.375rem] font-normal tracking-[-0.01em] md:text-[3.5rem] leading-[1.05]">{appealTitle(fete)}</h2>
        <p className="mx-auto mt-4 max-w-xl text-base text-white/80 md:text-lg">
          Répondez à quatre questions et votre site est en ligne. Une question avant ? Écrivez-nous sur WhatsApp.
        </p>
        <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <SignupLink tone="dark" />
          <WhatsAppLink tone="dark" label="Demander une démo" href={DEMO_URL} />
        </div>
      </section>

      <footer className="border-t border-neutral-200 bg-white px-5 py-12 text-[15px]">
        <div className="mx-auto grid max-w-6xl gap-10 md:grid-cols-[1.4fr_1fr_1fr_1.4fr]">
          <div>
            <Image src="/ZAYAAN.png" alt="Zayan" width={112} height={29} className="h-6 w-auto" />
            <p className="mt-4 max-w-xs text-ink-soft">Le logiciel des boutiques de beauté, de mode et de bijoux au Sénégal.</p>
          </div>
          <div>
            <h2 className="text-balance text-sm font-semibold text-zayan-night">Produit</h2>
            <ul className="mt-3 space-y-2">
              <li><a href={`${home}#${SECTION_IDS.features}`} className={FOOTER_LINK}>Fonctionnalités</a></li>
              <li><a href={`${home}#${SECTION_IDS.assistant}`} className={FOOTER_LINK}>Assistant WhatsApp</a></li>
              <li><a href={`${home}#${SECTION_IDS.pricing}`} className={FOOTER_LINK}>Tarifs</a></li>
            </ul>
          </div>
          <div>
            <h2 className="text-balance text-sm font-semibold text-zayan-night">Zayan</h2>
            <ul className="mt-3 space-y-2">
              {MARKETPLACE_PUBLIC && <li><a href={MARKETPLACE_URL} className={FOOTER_LINK}>Marketplace</a></li>}
              <li><a href={LEGAL_URL} className={FOOTER_LINK}>Mentions légales</a></li>
            </ul>
          </div>
          <div>
            <h2 className="text-balance text-sm font-semibold text-zayan-night">Contact</h2>
            <ul className="mt-3 space-y-2">
              <li>
                WhatsApp :{' '}
                <a href={WHATSAPP_URL} target="_blank" rel="noopener noreferrer" className={`${LINK_BASE} font-medium text-zayan hover:text-zayan-dark`}>
                  {ZAYAN_WHATSAPP_LABEL}
                </a>
              </li>
              <li><a href={`mailto:${CONTACT_EMAIL}`} className={FOOTER_LINK}>{CONTACT_EMAIL}</a></li>
              <li className="text-ink-soft">
                Une panne ou une question technique ?{' '}
                <a href={SUPPORT_TEL} className={`${LINK_BASE} whitespace-nowrap font-medium text-zayan-night hover:text-zayan`}>{SUPPORT_PHONE_LABEL}</a>
              </li>
            </ul>
          </div>
        </div>
        <div className="mx-auto mt-10 flex max-w-6xl flex-col gap-2 text-sm text-ink-muted sm:flex-row sm:justify-between">
          <p>© {new Date().getFullYear()} Zayan</p>
          {/* Licence gratuite de Freepik : citation obligatoire (captures de la boutique de démonstration). */}
          <p>
            Photos des boutiques de démonstration :{' '}
            <a href="https://www.freepik.com" target="_blank" rel="noopener noreferrer" className={`${LINK_BASE} underline underline-offset-2 hover:text-zayan-night`}>Freepik</a>
            {' '}et{' '}
            <a href="https://unsplash.com" target="_blank" rel="noopener noreferrer" className={`${LINK_BASE} underline underline-offset-2 hover:text-zayan-night`}>Unsplash</a>
          </p>
        </div>
      </footer>
    </>
  );
}
