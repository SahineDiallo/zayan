// Carte « Premiers pas » du tableau de bord (spec D2 §4.1) : cinq étapes
// cochées d'après les vraies données, la prochaine mise en avant. Repliable ;
// elle annonce « Votre boutique est prête » une fois, puis ne revient plus.
'use client';

import { useId, useState } from 'react';
import Link from 'next/link';
import { Check, ChevronDown, ChevronUp, Copy, MessageCircle, PartyPopper } from 'lucide-react';
import { CockpitButton } from '@/src/components/cockpit/Button';
import { useOnboarding, type OnboardingStepKey } from '@/src/hooks/useOnboarding';
import { shopLink, vendorHref } from '@/src/lib/shopUrl';

type Row = { title: string; text: string; action?: { label: string; href: string } };

const ROWS: Record<OnboardingStepKey, Row> = {
  logo: {
    title: 'Ajouter votre logo',
    text: 'Il s’affiche en haut de votre site.',
    action: { label: 'Ajouter le logo', href: '/vendeur/parametres' },
  },
  product: {
    title: 'Ajouter votre premier produit',
    text: 'Une photo, un prix, un stock : vos clients peuvent le commander.',
    action: { label: 'Ajouter un produit', href: '/vendeur/produits/nouveau' },
  },
  delivery: {
    title: 'Régler la livraison',
    text: 'Vos zones de livraison et leurs frais.',
    action: { label: 'Régler la livraison', href: '/vendeur/livraisons' },
  },
  site: {
    title: 'Personnaliser votre site',
    text: 'Vos textes, vos images, votre thème, puis « Publier ».',
    action: { label: 'Ouvrir Mon site', href: '/vendeur/boutique' },
  },
  share: { title: 'Partager votre boutique', text: 'Envoyez le lien de votre site à vos clients.' },
};

export default function OnboardingCard({ vendor }: { vendor: { id: string; name: string; slug: string } }) {
  const id = useId();
  const { state, collapse, markShared } = useOnboarding(vendor.id);
  const [notice, setNotice] = useState('');

  if (!state || (!state.visible && !state.just_completed)) return null;

  const progress = `${state.done} sur ${state.total}`;
  const shell = 'rounded-2xl border border-cockpit-outline-variant/30 bg-cockpit-surface-lowest';

  if (state.just_completed) {
    return (
      <section data-premiers-pas aria-labelledby={id} className={`${shell} flex items-center gap-3 p-4 md:p-5`}>
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-cockpit-primary-fixed/50">
          <PartyPopper aria-hidden className="h-5 w-5 text-cockpit-primary-container" />
        </span>
        <div>
          <h2 id={id} className="text-base font-bold">Votre boutique est prête</h2>
          <p className="text-sm text-cockpit-on-surface-variant">Les cinq premiers pas sont faits. Bonnes ventes&#8239;!</p>
        </div>
      </section>
    );
  }

  if (state.collapsed) {
    return (
      <section data-premiers-pas aria-labelledby={id} className={`${shell} flex items-center gap-3 px-4 py-3`}>
        <h2 id={id} className="text-sm font-bold">Premiers pas</h2>
        <span className="text-sm text-cockpit-on-surface-variant">{progress}</span>
        <button
          type="button"
          onClick={() => void collapse(false)}
          className="ml-auto inline-flex items-center gap-1 rounded-md px-2 py-1 text-sm font-semibold text-cockpit-primary-container hover:bg-cockpit-primary-fixed/30 focus-visible:outline-2 focus-visible:outline-cockpit-primary-container"
        >
          Ouvrir
          <ChevronDown aria-hidden className="h-4 w-4" />
        </button>
      </section>
    );
  }

  const url = () => new URL(shopLink(vendor.slug), window.location.origin).href;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url());
      setNotice('Lien copié');
    } catch {
      setNotice(`Copie impossible. Votre lien : ${url()}`);
      return;
    }
    await markShared();
  };
  const whatsapp = () => `https://wa.me/?text=${encodeURIComponent(`Découvrez ma boutique ${vendor.name} : ${url()}`)}`;
  const next = state.steps.find((step) => !step.done)?.key;

  return (
    <section data-premiers-pas aria-labelledby={id} className={`${shell} p-4 md:p-6`}>
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2 id={id} className="text-base font-bold">Premiers pas</h2>
          <p className="mt-0.5 text-sm text-cockpit-on-surface-variant">{progress}</p>
        </div>
        <button
          type="button"
          onClick={() => void collapse(true)}
          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-sm font-semibold text-cockpit-on-surface-variant hover:bg-cockpit-surface-container focus-visible:outline-2 focus-visible:outline-cockpit-primary-container"
        >
          Replier
          <ChevronUp aria-hidden className="h-4 w-4" />
        </button>
      </div>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-cockpit-primary-fixed/50" aria-hidden>
        <div
          className="h-full rounded-full bg-cockpit-primary-container motion-safe:transition-[width] motion-safe:duration-500"
          style={{ width: `${(state.done / state.total) * 100}%` }}
        />
      </div>

      <ol className="mt-4 space-y-2">
        {state.steps.map(({ key, done }) => {
          const row = ROWS[key];
          const current = key === next;
          return (
            <li
              key={key}
              data-etape={key}
              data-fait={done}
              className={`flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl px-3 py-3 ${current ? 'bg-cockpit-primary-fixed/25 ring-1 ring-cockpit-primary-container/30' : ''}`}
            >
              <span
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 ${done ? 'border-cockpit-primary-container bg-cockpit-primary-container text-white' : 'border-cockpit-outline-variant'}`}
              >
                {done && <Check aria-hidden className="h-3.5 w-3.5" strokeWidth={3} />}
              </span>
              <div className="min-w-0 flex-1 basis-48">
                <p className={`text-sm font-semibold ${done ? 'text-cockpit-on-surface-variant' : ''}`}>
                  {row.title}
                  <span className="sr-only">{done ? ' : fait' : ' : à faire'}</span>
                </p>
                {!done && <p className="text-xs text-cockpit-on-surface-variant">{row.text}</p>}
              </div>
              {key === 'share' ? (
                <div className="flex flex-wrap gap-2">
                  <CockpitButton type="button" size="sm" variant={current ? 'primary' : 'secondary'} onClick={() => void copy()}>
                    <Copy aria-hidden className="h-3.5 w-3.5" /> Copier le lien
                  </CockpitButton>
                  <CockpitButton asChild size="sm" variant="secondary">
                    <a href={whatsapp()} target="_blank" rel="noreferrer" onClick={() => void markShared()}>
                      <MessageCircle aria-hidden className="h-3.5 w-3.5" /> Partager sur WhatsApp
                    </a>
                  </CockpitButton>
                </div>
              ) : (
                !done &&
                row.action && (
                  <CockpitButton asChild size="sm" variant={current ? 'primary' : 'secondary'}>
                    <Link href={vendorHref(row.action.href)}>{row.action.label}</Link>
                  </CockpitButton>
                )
              )}
            </li>
          );
        })}
      </ol>
      <p aria-live="polite" className="mt-2 min-h-5 text-sm text-cockpit-on-surface-variant">
        {notice}
      </p>
    </section>
  );
}
