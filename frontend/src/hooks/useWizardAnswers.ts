// Réponses de l'assistant de création (spec D2 §3.1), gardées dans
// sessionStorage : un rechargement de la page ne perd rien. Effacées une fois
// la boutique créée. Si le navigateur refuse sessionStorage, elles restent en
// mémoire le temps de la visite.
'use client';

import { useCallback, useMemo, useSyncExternalStore } from 'react';
import { recommendTheme, SELLS, type SellsKey } from '@/src/lib/onboarding/sells';
import { THEMES } from '@/src/lib/storefront/themes';
import type { ThemeId } from '@/src/lib/storefront/tokens';

export type WizardAnswers = {
  name: string;
  slug: string;
  /** Vrai quand le marchand a choisi l'adresse lui-même. */
  slugEdited: boolean;
  sells: SellsKey[];
  /** Tant que themeTouched est faux, il suit recommendTheme(sells). */
  theme: ThemeId;
  themeTouched: boolean;
  whatsapp: string;
  wave: string;
  sameNumber: boolean;
  /** Étape en cours, de 0 à 3. */
  step: number;
};

const KEY = 'zayan:devenir-vendeur';
const SELLS_KEYS = new Set<string>(SELLS.map((item) => item.key));

let memory: string | null = null;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function snapshot(): string | null {
  try {
    return sessionStorage.getItem(KEY);
  } catch {
    return memory;
  }
}

function store(value: string | null) {
  memory = value;
  try {
    if (value === null) sessionStorage.removeItem(KEY);
    else sessionStorage.setItem(KEY, value);
  } catch {
    // Stockage refusé : la copie en mémoire suffit pour cette visite.
  }
  listeners.forEach((listener) => listener());
}

/** Lit des réponses enregistrées, en écartant tout ce qui n'a pas la bonne forme. */
function parse(raw: string | null): WizardAnswers {
  let saved: Record<string, unknown> = {};
  try {
    const value: unknown = raw ? JSON.parse(raw) : {};
    if (value && typeof value === 'object') saved = value as Record<string, unknown>;
  } catch {
    // Réponses illisibles : on repart de zéro.
  }
  const text = (key: string) => (typeof saved[key] === 'string' ? (saved[key] as string) : '');
  const flag = (key: string, fallback: boolean) => (typeof saved[key] === 'boolean' ? (saved[key] as boolean) : fallback);
  const sells = Array.isArray(saved.sells)
    ? SELLS.map((item) => item.key).filter((key) => (saved.sells as unknown[]).includes(key) && SELLS_KEYS.has(key))
    : [];
  const themeTouched = flag('themeTouched', false) && THEMES.includes(saved.theme as ThemeId);
  const step = typeof saved.step === 'number' ? Math.min(3, Math.max(0, Math.floor(saved.step))) : 0;
  return {
    name: text('name'),
    slug: text('slug'),
    slugEdited: flag('slugEdited', false),
    sells,
    theme: themeTouched ? (saved.theme as ThemeId) : recommendTheme(sells),
    themeTouched,
    whatsapp: text('whatsapp'),
    wave: text('wave'),
    sameNumber: flag('sameNumber', true),
    step,
  };
}

export function useWizardAnswers() {
  const raw = useSyncExternalStore(subscribe, snapshot, () => null);
  const answers = useMemo(() => parse(raw), [raw]);
  const update = useCallback((patch: Partial<WizardAnswers>) => {
    store(JSON.stringify({ ...parse(snapshot()), ...patch }));
  }, []);
  const clear = useCallback(() => store(null), []);
  // Réponses venues de la démo : seulement si rien n'est encore commencé.
  const seed = useCallback((values: { name?: string; sells?: SellsKey[]; theme?: ThemeId }) => {
    const current = parse(snapshot());
    if (current.name.trim() || current.sells.length > 0) return;
    store(JSON.stringify({
      ...current,
      ...(values.name ? { name: values.name } : {}),
      ...(values.sells ? { sells: values.sells } : {}),
      ...(values.theme ? { theme: values.theme, themeTouched: true } : {}),
    }));
  }, []);
  return { answers, update, clear, seed };
}
