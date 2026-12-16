// app/presentation/fonctionnalites/[module]/page.tsx : une page par module de
// Zayan (lib/presentationModules.ts). À la racine (marketplace sur son
// sous-domaine), servie sous /fonctionnalites/<module> (proxy.ts) et
// indexée ; sinon sous /presentation/fonctionnalites/<module>, non indexée,
// comme l'accueil.

import type { Metadata } from 'next';
import Image from 'next/image';
import { notFound } from 'next/navigation';
import { ArrowLeft, Check } from 'lucide-react';
import { ASSISTANT_CHAT } from '@/src/components/presentation/AssistantSection';
import { SignupLink, WhatsAppLink } from '@/src/components/presentation/CtaLinks';
import { display, text } from '@/src/components/presentation/fonts';
import ModuleGrid from '@/src/components/presentation/ModuleGrid';
import { ComparisonTable } from '@/src/components/presentation/PlanComparison';
import PresentationFooter from '@/src/components/presentation/PresentationFooter';
import PresentationNav from '@/src/components/presentation/PresentationNav';
import { VITRINE } from '@/src/components/presentation/vitrine';
import WhatsAppChat from '@/src/components/presentation/WhatsAppChat';
import { PRESENTATION_HOME, SECTION_IDS, featurePath, loadPlans } from '@/src/lib/presentation';
import { MODULES, findModule, type PresentationModule } from '@/src/lib/presentationModules';
import { HOME_URL, MARKETPLACE_SUBDOMAIN_ENABLED } from '@/src/lib/shopUrl';

/** Adresse de la racine, pour les liens absolus des métadonnées. */
const SITE_URL = HOME_URL ?? process.env.NEXT_PUBLIC_URL;

type Props = { params: Promise<{ module: string }> };

// Les dix pages sont connues : toute autre adresse est une 404.
export const dynamicParams = false;
export function generateStaticParams() {
  return MODULES.map(({ slug }) => ({ module: slug }));
}

// Régénérée au plus toutes les 10 minutes (offres lues depuis l'API).
export const revalidate = 600;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const feature = findModule((await params).module);
  if (!feature) return {};
  return {
    metadataBase: SITE_URL ? new URL(SITE_URL) : undefined,
    title: { absolute: `${feature.metaTitle} | Zayan` },
    description: feature.description,
    robots: { index: MARKETPLACE_SUBDOMAIN_ENABLED, follow: true },
    alternates: MARKETPLACE_SUBDOMAIN_ENABLED ? { canonical: featurePath(feature.slug) } : undefined,
    openGraph: {
      type: 'website',
      siteName: 'Zayan',
      locale: 'fr_SN',
      title: `${feature.title} | Zayan`,
      description: feature.description,
      // L'image d'aperçu de l'accueil (app/presentation/opengraph-image.tsx) :
      // les pages enfants n'en héritent pas quand elles déclarent openGraph.
      images: [{ url: '/presentation/opengraph-image', width: 1200, height: 630, type: 'image/png', alt: 'Zayan, le logiciel des boutiques de beauté, de mode et de bijoux au Sénégal' }],
    },
  };
}

/** Capture d'écran ou conversation d'exemple ; rien pour les modules sans image. */
function Visual({ feature }: { feature: PresentationModule }) {
  if (feature.chat) return <WhatsAppChat messages={ASSISTANT_CHAT} animated={false} className="mx-auto max-w-[380px]" />;
  if (!feature.shot) return null;
  const { image, alt, phone } = feature.shot;
  if (phone) {
    return (
      <div className="mx-auto w-[62%] max-w-[17rem] rounded-[1.9rem] bg-neutral-950 p-2 shadow-[0_40px_80px_-35px_rgba(36,6,26,0.6)]">
        <Image src={image} alt={alt} placeholder="blur" priority sizes="(min-width: 1024px) 17rem, 62vw" className="h-auto w-full rounded-[1.5rem]" />
      </div>
    );
  }
  return (
    <div className="overflow-hidden rounded-xl bg-white shadow-[0_40px_90px_-40px_rgba(36,6,26,0.45)] ring-1 ring-zayan-night/10">
      <Image src={image} alt={alt} placeholder="blur" priority sizes="(min-width: 1024px) 36rem, 100vw" className="h-auto w-full" />
    </div>
  );
}

export default async function FeaturePage({ params }: Props) {
  const feature = findModule((await params).module);
  if (!feature) notFound();
  const plans = feature.rows.length ? await loadPlans() : null;
  const { icon: Icon } = feature;
  const visual = Boolean(feature.chat || feature.shot);
  const H2 = 'font-display text-balance text-[2.375rem] font-normal leading-[1.05] tracking-[-0.01em] text-zayan-night md:text-5xl';

  return (
    <div id="haut" className={`${display.variable} ${text.className} bg-white text-zayan-night`}>
      <a href="#contenu" className="sr-only z-50 rounded-full bg-zayan px-4 py-2 font-semibold text-white focus:not-sr-only focus:fixed focus:left-4 focus:top-3">
        Aller au contenu
      </a>
      <PresentationNav home={PRESENTATION_HOME} />
      <main id="contenu" className="space-y-3 sm:space-y-4">
        <section data-module-haut className="px-5 pb-14 pt-8 md:pb-20 md:pt-12">
          <div className="mx-auto max-w-6xl">
            <a
              href={`${PRESENTATION_HOME}#${SECTION_IDS.features}`}
              className="inline-flex min-h-11 items-center gap-2 rounded-md text-[15px] font-medium text-ink-soft transition-colors hover:text-zayan focus-visible:outline-2 focus-visible:outline-zayan"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden />
              Tous les modules
            </a>
            <div className={`mt-6 grid items-center gap-12 ${visual ? 'lg:grid-cols-2 lg:gap-16' : ''}`}>
              <div className={visual ? '' : 'max-w-3xl'}>
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-zayan/10 text-zayan">
                  <Icon className="h-6 w-6" aria-hidden />
                </span>
                <h1 className="font-display mt-6 text-balance text-[2.75rem] font-normal leading-[1.02] tracking-[-0.01em] text-zayan-night sm:text-[3.5rem]">
                  {feature.title}
                </h1>
                <p className="mt-5 max-w-xl text-lg leading-relaxed text-ink-soft">{feature.intro}</p>
                <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                  <SignupLink />
                  <WhatsAppLink />
                </div>
                <p className="mt-3 text-sm text-ink-muted">Gratuit pour commencer, rien à payer à l’inscription.</p>
              </div>
              {visual && <Visual feature={feature} />}
            </div>
          </div>
        </section>

        <section data-module-points className={`bg-zayan-soft px-5 py-16 md:py-24 ${VITRINE}`}>
          <div className="mx-auto max-w-6xl">
            <h2 className={H2}>Ce que vous pouvez faire</h2>
            <ul className={`mt-10 grid gap-x-10 gap-y-8 sm:grid-cols-2 ${feature.points.length === 4 ? 'lg:grid-cols-4' : 'lg:grid-cols-3'}`}>
              {feature.points.map((point) => (
                <li key={point.title} className="flex gap-4 sm:flex-col sm:gap-3">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-zayan text-white">
                    <Check className="h-4 w-4" aria-hidden />
                  </span>
                  <div>
                    <h3 className="text-lg font-bold tracking-tight text-zayan-night">{point.title}</h3>
                    <p className="mt-1 text-[15px] leading-relaxed text-ink-soft">{point.text}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {(feature.rows.length === 0 || plans) && (
          <section data-offres className="px-5 py-16 md:py-24">
            <div className="mx-auto max-w-6xl">
              <h2 className={H2}>{'Dans quelles offres ?'}</h2>
              {feature.rows.length === 0 ? (
                <p className="mt-4 max-w-2xl text-lg text-ink-soft">Inclus dans toutes les offres, y compris l’offre gratuite.</p>
              ) : (
                plans && (
                  <div className="relative mt-8 overflow-x-auto rounded-3xl bg-white ring-1 ring-zayan-night/10">
                    <ComparisonTable plans={plans} rows={feature.rows} caption={`${feature.name} : ce que contient chaque offre Zayan`} className="min-w-[38rem]" />
                  </div>
                )
              )}
              <a
                href={`${PRESENTATION_HOME}#${SECTION_IDS.pricing}`}
                className="mt-6 inline-flex min-h-11 items-center rounded-md text-[15px] font-semibold text-zayan underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-zayan"
              >
                Voir les prix des offres
              </a>
            </div>
          </section>
        )}

        <section data-autres-modules className={`bg-zayan-soft px-5 py-16 md:py-24 ${VITRINE}`}>
          <div className="mx-auto max-w-6xl">
            <h2 className={H2}>Les autres modules</h2>
            <div className="mt-10">
              <ModuleGrid exclude={feature.slug} />
            </div>
          </div>
        </section>
      </main>
      <PresentationFooter home={PRESENTATION_HOME} />
    </div>
  );
}
