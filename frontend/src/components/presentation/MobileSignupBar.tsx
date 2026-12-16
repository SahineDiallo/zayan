'use client';
// Sur téléphone, « Créer ma boutique » reste à portée de pouce : une barre en
// bas de l'écran, une fois le haut de page passé (son bouton n'est plus
// visible), cachée sur le dernier appel et le pied de page qui ont déjà le
// leur. Rendue dans <body> (portail) : le haut de page isole ses calques.

import { useEffect, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { MessageCircle } from 'lucide-react';
import { SignupLink } from '@/src/components/presentation/CtaLinks';
import { text } from '@/src/components/presentation/fonts';
import { WHATSAPP_URL } from '@/src/lib/presentation';

const noop = () => () => {};

/** `href` : l'inscription avec les réponses déjà données dans la démo. */
export default function MobileSignupBar({ href }: { href: string }) {
  const mounted = useSyncExternalStore(noop, () => true, () => false);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const hero = document.querySelector('[data-section="hero"]');
    const hideOn = [...document.querySelectorAll('[data-section="appel"], footer')];
    if (!hero || typeof IntersectionObserver === 'undefined') return;
    const seen = new Map<Element, boolean>([[hero, true]]);
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) seen.set(entry.target, entry.isIntersecting);
        setVisible(!seen.get(hero) && !hideOn.some((el) => seen.get(el)));
      },
      // Le menu collant (h-16) cache le bas du haut de page : il ne compte pas comme visible.
      { rootMargin: '-64px 0px 0px 0px' },
    );
    observer.observe(hero);
    hideOn.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  if (!mounted) return null;
  return createPortal(
    <div
      data-barre-inscription
      inert={!visible}
      className={`${text.className} fixed inset-x-0 bottom-0 z-30 border-t border-neutral-200 bg-white/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur transition-transform duration-300 motion-reduce:transition-none md:hidden ${
        visible ? 'translate-y-0' : 'translate-y-full'
      }`}
    >
      <div className="flex items-center gap-2">
        <SignupLink href={href} className="flex-1" />
        <a
          href={WHATSAPP_URL}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Discuter sur WhatsApp"
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-neutral-300 text-zayan-night focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zayan"
        >
          <MessageCircle className="h-5 w-5" aria-hidden />
        </a>
      </div>
    </div>,
    document.body,
  );
}
