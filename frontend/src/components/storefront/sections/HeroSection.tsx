'use client';
// Grande bannière : 1 à 5 diapositives. Plusieurs : défilement toutes les
// 6 s, arrêté au survol, au focus et si l'appareil demande moins
// d'animations (spec §5.2). Mise en page propre à chaque thème.

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ButtonLink, MediaImage, Monogram, SectionShell, Spiral, type SectionProps } from '../parts';
import { useShopName } from '../ShopName';
import type { ResolvedSettings } from '@/src/lib/storefront/types';

type Slide = ResolvedSettings['hero']['slides'][number];

const INTERVAL = 6000;

function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduced(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return reduced;
}

function SlideBody({
  slide,
  index,
  props,
}: {
  slide: Slide;
  index: number;
  props: SectionProps<ResolvedSettings['hero']>;
}) {
  const { theme, background, headingId, asH1 } = props;
  const shopName = useShopName();
  const Title = index === 0 && asH1 ? 'h1' : 'h2';
  const onBrand = background === 'brand';
  const first = index === 0;
  const title = slide.title && (
    <Title
      id={first ? headingId : undefined}
      className={`font-heading text-balance ${
        theme === 'BISSAP'
          ? 'text-5xl font-extrabold leading-[0.92] tracking-tight md:text-7xl'
          : theme === 'SALOUM'
            ? 'text-4xl leading-tight tracking-wide md:text-[3.25rem]'
            : theme === 'TERANGA'
              ? 'text-3xl font-bold leading-tight tracking-tight md:text-5xl'
              : theme === 'THIOURAYE'
                ? 'text-4xl leading-[1.05] md:text-6xl lg:text-7xl'
              : 'text-4xl leading-[1.08] md:text-6xl xl:text-7xl'
      }`}
    >
      {slide.title}
    </Title>
  );
  // Thiouraye : le texte est posé sur l'image, sous un voile sombre.
  const overImage = theme === 'THIOURAYE';
  const text = slide.text && (
    <p
      className={`mt-5 max-w-xl text-lg leading-relaxed ${onBrand ? 'opacity-90' : overImage ? 'text-white/85' : 'text-[var(--ink-muted)]'} ${
        theme === 'SALOUM' || overImage ? 'mx-auto' : ''
      }`}
    >
      {slide.text}
    </p>
  );
  const button = slide.button_link && (
    <div className="mt-8">
      <ButtonLink link={slide.button_link} label={slide.button_label} theme={theme} onBrand={onBrand} />
    </div>
  );
  const media = slide.image ? (
    <MediaImage image={slide.image} priority={first} sizes="(min-width: 768px) 50vw, 100vw" fallbackAlt={slide.title} />
  ) : (
    <Monogram text={shopName} className="h-full w-full" />
  );

  if (theme === 'SALOUM') {
    return (
      <div>
        <div className="aspect-[4/5] w-full overflow-hidden sm:aspect-[16/9] lg:aspect-[21/9]">{media}</div>
        {(title || text || button) && (
          <div className="site-container mx-auto max-w-3xl px-4 pt-12 text-center md:pt-16">
            {title}
            {text}
            {button}
          </div>
        )}
      </div>
    );
  }

  if (theme === 'THIOURAYE') {
    return (
      <div className="relative isolate flex min-h-[78svh] items-end overflow-hidden md:min-h-[40rem]">
        <div className="absolute inset-0 -z-20">{media}</div>
        <div aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-t from-black/85 via-black/45 to-black/15" />
        {(title || text || button) && (
          <div className="site-container mx-auto w-full max-w-3xl px-4 pb-14 pt-32 text-center text-white md:pb-20">
            {title}
            {text}
            {button}
          </div>
        )}
      </div>
    );
  }

  // Teranga : bannière en carte arrondie ; sur téléphone le texte passe sous
  // l'image, sur ordinateur il est à gauche et l'image à droite.
  if (theme === 'TERANGA') {
    return (
      <div className="site-container px-4">
        <div className="grid overflow-hidden rounded-[var(--radius-media)] bg-[var(--surface-alt)] md:grid-cols-2">
          <div className="aspect-[4/3] w-full overflow-hidden md:order-2 md:aspect-auto md:min-h-[24rem]">{media}</div>
          {(title || text || button) && <div className="self-center p-6 md:order-1 md:p-12">{title}{text}{button}</div>}
        </div>
      </div>
    );
  }

  if (theme === 'BISSAP') {
    return (
      <div className="site-container relative grid items-center gap-12 px-4 md:grid-cols-[1.15fr_1fr]">
        <div className="relative z-10">
          {title}
          {text}
          {button}
        </div>
        <div className="relative mx-auto aspect-[4/5] w-[78%] max-w-sm rotate-3 overflow-hidden shadow-[-14px_14px_0_rgba(0,0,0,0.28)]">
          {media}
        </div>
      </div>
    );
  }

  return (
    <div className="site-container grid items-center gap-10 px-4 md:grid-cols-2 md:gap-16">
      <div className="order-2 text-center md:order-1 md:text-left">
        {title}
        {text}
        {button}
      </div>
      <div className="order-1 mx-auto aspect-[4/5] w-full max-w-md overflow-hidden rounded-[999px_999px_1.25rem_1.25rem] md:order-2">
        {media}
      </div>
    </div>
  );
}

export default function HeroSection(props: SectionProps<ResolvedSettings['hero']>) {
  const { settings, theme, background, headingId } = props;
  const slides = settings.slides;
  const [current, setCurrent] = useState(0);
  const [paused, setPaused] = useState(false);
  const reduced = useReducedMotion();
  const many = slides.length > 1;
  const active = Math.min(current, slides.length - 1);

  useEffect(() => {
    if (!many || paused || reduced) return;
    const timer = window.setInterval(() => setCurrent((i) => (i + 1) % slides.length), INTERVAL);
    return () => window.clearInterval(timer);
  }, [many, paused, reduced, slides.length]);

  const go = (step: number) => setCurrent((active + step + slides.length) % slides.length);

  return (
    <SectionShell
      background={background}
      labelledBy={slides[0]?.title ? headingId : undefined}
      className={theme === 'SALOUM' || theme === 'THIOURAYE' ? '!pt-0' : theme === 'TERANGA' ? '!pt-4 md:!pt-8' : ''}
    >
      {theme === 'BISSAP' && <Spiral className="-right-16 -top-20 hidden h-80 w-80 opacity-25 md:block" />}
      <div
        aria-roledescription={many ? 'carrousel' : undefined}
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        onFocus={() => setPaused(true)}
        onBlur={() => setPaused(false)}
      >
        {slides.map((slide, index) => (
          <div
            key={index}
            role={many ? 'group' : undefined}
            aria-roledescription={many ? 'diapositive' : undefined}
            aria-label={many ? `${index + 1} sur ${slides.length}` : undefined}
            hidden={index !== active}
            className={many ? 'sf-fade' : undefined}
          >
            <SlideBody slide={slide} index={index} props={props} />
          </div>
        ))}
        {many && (
          <div className={`site-container mt-10 flex items-center justify-center gap-3 px-4 ${theme === 'SALOUM' || theme === 'THIOURAYE' ? '' : 'md:justify-start'}`}>
            <button
              type="button"
              onClick={() => go(-1)}
              aria-label="Diapositive précédente"
              className="grid h-11 w-11 place-items-center rounded-full border border-current/30 transition hover:border-current"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            {slides.map((_, index) => (
              <button
                key={index}
                type="button"
                onClick={() => setCurrent(index)}
                aria-label={`Aller à la diapositive ${index + 1}`}
                aria-current={index === active ? 'true' : undefined}
                className="grid h-11 w-6 place-items-center"
              >
                <span
                  className={`block h-2 rounded-full bg-current transition-all ${index === active ? 'w-6' : 'w-2 opacity-40'}`}
                />
              </button>
            ))}
            <button
              type="button"
              onClick={() => go(1)}
              aria-label="Diapositive suivante"
              className="grid h-11 w-11 place-items-center rounded-full border border-current/30 transition hover:border-current"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </div>
        )}
      </div>
    </SectionShell>
  );
}
