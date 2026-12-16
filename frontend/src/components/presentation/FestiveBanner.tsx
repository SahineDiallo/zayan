'use client';
// Bandeau des fêtes au-dessus du menu de l'accueil (période : lib/fetes/noel) :
// Noël jusqu'au 25 décembre, puis le nouvel an. La croix le ferme pour la
// visite (sessionStorage).

import { useSyncExternalStore } from 'react';
import { Gift, X } from 'lucide-react';
import type { FestiveMoment } from '@/src/lib/fetes/noel';
import { SIGNUP_URL } from '@/src/lib/presentation';

const STORAGE_KEY = 'zayan-fetes-ferme';
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function isClosed() {
  try {
    return sessionStorage.getItem(STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function close() {
  try {
    sessionStorage.setItem(STORAGE_KEY, '1');
  } catch {
    // Stockage refusé (navigation privée) : le bandeau se ferme quand même pour cette page.
  }
  listeners.forEach((listener) => listener());
}

export default function FestiveBanner({ fete }: { fete: FestiveMoment }) {
  const closed = useSyncExternalStore(subscribe, isClosed, () => false);
  if (closed) return null;
  return (
    <div role="region" aria-label="Message des fêtes" data-bandeau-fetes className="bg-zayan-night text-white">
      <div className="mx-auto flex max-w-6xl items-center gap-3 py-2 pl-5 pr-2 text-sm">
        <Gift className="h-4 w-4 shrink-0 text-[#FFD166]" aria-hidden />
        <p className="flex-1 leading-snug">
          {fete.phase === 'noel' ? (
            <>
              <span className="font-semibold">Bonnes fêtes de fin d’année !</span>{' '}
              <span className="hidden sm:inline">Ouvrez votre boutique en ligne avant Noël : vos clients cherchent déjà leurs cadeaux.</span>
              <span className="sm:hidden">Ouvrez votre boutique avant Noël.</span>
            </>
          ) : (
            <>
              <span className="font-semibold">Bonne année {fete.year} !</span>{' '}
              <span className="hidden sm:inline">Commencez l’année avec votre boutique en ligne.</span>
              <span className="sm:hidden">Lancez votre boutique en {fete.year}.</span>
            </>
          )}{' '}
          <a
            href={SIGNUP_URL}
            className="whitespace-nowrap font-semibold text-[#FFD166] underline underline-offset-4 hover:decoration-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            Créer ma boutique
          </a>
        </p>
        <button
          type="button"
          onClick={close}
          aria-label="Fermer le message des fêtes"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white/80 hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-white"
        >
          <X className="h-4 w-4" aria-hidden />
        </button>
      </div>
    </div>
  );
}
