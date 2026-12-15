'use client';

// Démo vivante du haut de la page de présentation : la visiteuse tape le nom de
// sa boutique, coche ce qu'elle vend, choisit un thème, et voit son site se
// dessiner. Aucun appel au serveur : rien n'est réservé. « Créer ma boutique »
// emporte ses réponses dans l'assistant (lib/onboarding/demo).

import { useEffect, useId, useState, type ReactNode } from 'react';
import { Check } from 'lucide-react';
import SiteMiniature from '@/src/components/onboarding/SiteMiniature';
import FestiveGarland from '@/src/components/presentation/FestiveGarland';
import MobileSignupBar from '@/src/components/presentation/MobileSignupBar';
import { SignupLink, WhatsAppLink } from '@/src/components/presentation/CtaLinks';
import { PRUNE_DOTS } from '@/src/components/presentation/vitrine';
import { demoQuery, SHOP_NAME_MAX } from '@/src/lib/onboarding/demo';
import { recommendTheme, SELLS, sellsText, slugFromName, type SellsKey } from '@/src/lib/onboarding/sells';
import { SIGNUP_URL } from '@/src/lib/presentation';
import { shopHostLabel } from '@/src/lib/shopUrl';
import { THEME_META, THEMES } from '@/src/lib/storefront/themes';
import type { ThemeId } from '@/src/lib/storefront/types';

const ANNOUNCE_DELAY_MS = 600;

/**
 * `children` : le titre et le sous-titre, rendus par le serveur (Hero).
 * `festive` : guirlande de Noël sur la vitrine (période des fêtes).
 */
export default function LiveDemo({ children, festive = false }: { children: ReactNode; festive?: boolean }) {
  const nameId = useId();
  const [name, setName] = useState('');
  const [sells, setSells] = useState<SellsKey[]>([]);
  // Thème choisi par la visiteuse ; sinon, le thème conseillé suit ses cases.
  const [chosen, setChosen] = useState<ThemeId | null>(null);
  // Le fondu ne répond qu'à un geste, jamais au chargement.
  const [fade, setFade] = useState(false);
  const [announcement, setAnnouncement] = useState('');

  const recommended = recommendTheme(sells);
  const theme = chosen ?? recommended;
  const shownName = name.trim() || 'Votre boutique';
  const slug = slugFromName(name) || 'votre-boutique';
  const host = shopHostLabel(slug);
  const href = `${SIGNUP_URL}${demoQuery({ name, sells, theme })}`;

  // Lecteurs d'écran : thème et adresse annoncés une fois la frappe finie.
  useEffect(() => {
    if (!name && sells.length === 0 && chosen === null) return;
    const timer = setTimeout(
      () => setAnnouncement(`Thème ${THEME_META[theme].name}, adresse ${host}`),
      ANNOUNCE_DELAY_MS,
    );
    return () => clearTimeout(timer);
  }, [theme, host, name, sells.length, chosen]);

  const toggleSells = (key: SellsKey, checked: boolean) => {
    const next = checked ? SELLS.filter((item) => item.key === key || sells.includes(item.key)).map((item) => item.key) : sells.filter((item) => item !== key);
    if (chosen === null && recommendTheme(next) !== recommended) setFade(true);
    setSells(next);
  };

  const chooseTheme = (id: ThemeId) => {
    setFade(true);
    setChosen(id);
  };

  const actions = (tone: 'light' | 'dark') => (
    <>
      <div className="flex flex-col gap-3 sm:flex-row">
        <SignupLink tone={tone} href={href} />
        <WhatsAppLink tone={tone} />
      </div>
      <p className={`mt-3 text-sm ${tone === 'light' ? 'text-ink-muted' : 'text-white/75'}`}>
        Gratuit pour commencer, rien à payer à l’inscription.
      </p>
    </>
  );

  return (
    <div data-demo className="grid lg:min-h-[44rem] lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
      <div className="px-5 pb-12 pt-12 md:px-10 md:pt-16 lg:py-14 lg:pl-[max(2.5rem,calc((100vw-76rem)/2))] lg:pr-14">
        {children}

        <form className="mt-8 max-w-xl" onSubmit={(event) => event.preventDefault()}>
          <p className="mb-4 text-lg font-bold tracking-tight text-zayan">Essayez : tapez le nom de votre boutique.</p>
          <label htmlFor={nameId} className="block text-sm font-semibold text-zayan-night">
            Nom de votre boutique
          </label>
          <input
            id={nameId}
            type="text"
            value={name}
            maxLength={SHOP_NAME_MAX}
            onChange={(event) => setName(event.target.value)}
            placeholder="Atelier Nafi"
            autoComplete="off"
            spellCheck={false}
            className="mt-2 min-h-13 w-full rounded-xl border border-neutral-300 bg-white px-4 text-lg text-zayan-night shadow-sm placeholder:text-neutral-400 focus:border-zayan focus:outline-none focus:ring-4 focus:ring-zayan/15"
          />

          <fieldset className="mt-7">
            <legend className="text-sm font-semibold text-zayan-night">Ce que vous vendez</legend>
            <div className="mt-3 flex flex-wrap gap-2">
              {SELLS.map((item) => {
                const checked = sells.includes(item.key);
                return (
                  <label
                    key={item.key}
                    className="relative inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full border border-neutral-300 bg-white px-4 text-sm font-medium text-ink-soft transition-colors hover:border-zayan has-[:checked]:border-zayan has-[:checked]:bg-zayan has-[:checked]:text-white has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-zayan"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(event) => toggleSells(item.key, event.target.checked)}
                      className="absolute inset-0 cursor-pointer appearance-none rounded-full opacity-0"
                    />
                    {checked && <Check aria-hidden className="h-4 w-4" />}
                    {item.label}
                  </label>
                );
              })}
            </div>
          </fieldset>

          <div className="mt-8 hidden lg:block">{actions('light')}</div>
        </form>
      </div>

      {/* Vitrine : à droite sur grand écran, en carte sous le formulaire sur téléphone. */}
      <div
        data-vitrine
        className={`relative mb-3 ms-3 me-3 overflow-hidden rounded-[2rem] sm:ms-4 sm:me-4 lg:my-4 lg:ms-0 lg:rounded-[2.5rem] ${PRUNE_DOTS}`}
      >

        {festive && <FestiveGarland />}
        <div className={`relative mx-auto w-full max-w-[34rem] px-5 pb-10 sm:px-8 lg:px-12 lg:pb-16 ${festive ? 'pt-16 lg:pt-20' : 'pt-10 lg:pt-16'}`}>
          <div key={theme} className={fade ? 'sf-fade' : undefined}>
            <SiteMiniature theme={theme} name={shownName} slug={slug} text={sellsText(sells)} showAddress={false} />
          </div>
          <p className="mt-4 truncate text-center text-sm font-semibold tracking-wide">{host}</p>
          <p className="mt-0.5 text-center text-xs text-white/75">Votre adresse est vérifiée à l’inscription.</p>

          <fieldset className="mt-7">
            <legend className="text-sm font-semibold">Thème du site</legend>
            <div className="mt-3 grid grid-cols-3 gap-2">
              {THEMES.map((id) => (
                <label
                  key={id}
                  className="relative flex min-h-14 cursor-pointer flex-col items-center justify-center rounded-xl border border-white/30 px-2 py-2 text-center text-sm font-semibold transition-colors hover:border-white/70 has-[:checked]:border-white has-[:checked]:bg-white has-[:checked]:text-zayan-night has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-white"
                >
                  <input
                    type="radio"
                    name="demo-theme"
                    value={id}
                    checked={theme === id}
                    onChange={() => chooseTheme(id)}
                    className="absolute inset-0 cursor-pointer appearance-none opacity-0"
                  />
                  {THEME_META[id].name}
                  {id === recommended && <span className="mt-0.5 text-[11px] font-medium opacity-80">Conseillé pour vous</span>}
                </label>
              ))}
            </div>
          </fieldset>

          <div className="mt-9 lg:hidden">{actions('dark')}</div>
        </div>
      </div>

      <MobileSignupBar href={href} />
      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>
    </div>
  );
}
