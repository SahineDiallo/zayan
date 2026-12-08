'use client';

// Assistant de création d'une boutique (spec D2 §3) : quatre étapes courtes,
// la miniature du site en direct, et le site en ligne dès la fin.

import { Suspense, useEffect, useRef, useState, type FormEvent } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { mutate as revalidate } from 'swr';
import { Loader2 } from 'lucide-react';
import { useSession } from '@/src/hooks/useSession';
import { useVendor } from '@/src/hooks/useVendor';
import { useWizardAnswers } from '@/src/hooks/useWizardAnswers';
import { ApiError, apiClient } from '@/src/lib/apiClient';
import { extractErrorMessage } from '@/src/lib/errors';
import { appUrl } from '@/src/lib/shopUrl';
import { parseSeed } from '@/src/lib/onboarding/demo';
import { recommendTheme, sellsText, slugFromName, type SellsKey } from '@/src/lib/onboarding/sells';
import type { ThemeId } from '@/src/lib/storefront/tokens';
import { CockpitButton } from '@/src/components/cockpit/Button';
import SiteMiniature from '@/src/components/onboarding/SiteMiniature';
import WizardLayout, { WIZARD_STEPS } from '@/src/components/onboarding/wizard/WizardLayout';
import StepName, { NAME_MAX, NAME_MIN, useSlugCheck } from '@/src/components/onboarding/wizard/StepName';
import StepSells from '@/src/components/onboarding/wizard/StepSells';
import StepTheme from '@/src/components/onboarding/wizard/StepTheme';
import StepNumbers, { cleanPhone, isSenegalPhone } from '@/src/components/onboarding/wizard/StepNumbers';
import Done from '@/src/components/onboarding/wizard/Done';

type Created = { name: string; slug: string; theme: ThemeId; sells: SellsKey[] };

const TITLES = ['Le nom de votre boutique', 'Que vendez-vous ?', 'Choisissez votre thème', 'Vos numéros'];
const LOST = 'Connexion perdue. Vos réponses sont gardées, réessayez.';

/** Premier message d'une erreur de champ renvoyée par Django. */
function firstMessage(value: unknown): string | undefined {
  if (Array.isArray(value)) return value.length ? String(value[0]) : undefined;
  return typeof value === 'string' ? value : undefined;
}

function Wizard({ firstName, onCreated }: { firstName: string; onCreated: (created: Created) => void }) {
  const { answers, update, clear } = useWizardAnswers();
  const { refresh: refreshVendor } = useVendor();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const shownStep = useRef(answers.step);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);
  const [phoneErrors, setPhoneErrors] = useState<{ whatsapp?: string; wave?: string }>({});

  const step = answers.step;
  const name = answers.name.trim();
  const slug = answers.slugEdited ? answers.slug : slugFromName(answers.name);
  const { check, pending, failed, retry } = useSlugCheck(name, slug);
  const text = sellsText(answers.sells);

  // Le focus passe au titre de l'étape à chaque changement d'étape.
  useEffect(() => {
    if (shownStep.current === step) return;
    shownStep.current = step;
    titleRef.current?.focus();
  }, [step]);

  const valid = [
    name.length >= NAME_MIN && name.length <= NAME_MAX && !nameError && Boolean(check?.available && check.name_available),
    answers.sells.length > 0,
    true,
    isSenegalPhone(answers.whatsapp) && (answers.sameNumber || isSenegalPhone(answers.wave)),
  ][step];

  const go = (next: number) => {
    setError(null);
    update({ step: next });
  };

  const create = async () => {
    setSubmitting(true);
    setError(null);
    setPhoneErrors({});
    const whatsapp = cleanPhone(answers.whatsapp);
    try {
      const vendor = await apiClient.post<{ name: string; slug: string }>('/vendors/', {
        name,
        slug,
        sells: answers.sells,
        theme: answers.theme,
        whatsapp_number: whatsapp,
        wave_number: answers.sameNumber ? whatsapp : cleanPhone(answers.wave),
      });
      onCreated({ name: vendor.name || name, slug: vendor.slug || slug, theme: answers.theme, sells: answers.sells });
      clear();
      void refreshVendor();
    } catch (err) {
      setSubmitting(false);
      // Les réponses restent : aucune erreur ne les efface.
      if (!(err instanceof ApiError)) {
        setError(LOST);
        return;
      }
      const body = (err.body && typeof err.body === 'object' ? err.body : {}) as Record<string, unknown>;
      if (body.slug || body.name) {
        // Adresse ou nom pris entre-temps : retour à l'étape 1, qui montre la proposition du serveur.
        await revalidate((key) => Array.isArray(key) && key[0] === 'slug-check');
        setNameError(firstMessage(body.name) ?? null);
        go(0);
      } else if (body.whatsapp_number || body.wave_number) {
        setPhoneErrors({ whatsapp: firstMessage(body.whatsapp_number), wave: firstMessage(body.wave_number) });
      } else if (body.theme) {
        go(2);
        setError(firstMessage(body.theme) ?? null);
      } else {
        setError(extractErrorMessage(err, 'La création de la boutique a échoué. Réessayez.'));
      }
    }
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!valid || submitting) return;
    if (step < WIZARD_STEPS - 1) go(step + 1);
    else void create();
  };

  const hints = [
    `Bonjour${firstName ? ` ${firstName}` : ''} ! Votre site sera en ligne à la fin de ces quatre étapes.`,
    'Choisissez tout ce qui s’applique.',
    'Le thème conseillé suit vos réponses.',
    'WhatsApp pour parler à vos clients, Wave pour recevoir leurs paiements.',
  ];

  return (
    <form onSubmit={submit} noValidate>
      <WizardLayout
        step={step}
        title={TITLES[step]}
        titleRef={titleRef}
        hint={hints[step]}
        error={error}
        preview={
          <div key={answers.theme} className="sf-fade">
            <SiteMiniature theme={answers.theme} name={name || 'Votre boutique'} slug={slug} text={text} />
          </div>
        }
        footer={
          <>
            {step > 0 && (
              <CockpitButton type="button" variant="secondary" size="lg" onClick={() => go(step - 1)} disabled={submitting}>
                Retour
              </CockpitButton>
            )}
            <CockpitButton type="submit" size="lg" disabled={!valid || submitting} className="flex-1">
              {submitting && <Loader2 aria-hidden className="h-4 w-4 motion-safe:animate-spin" />}
              {step < WIZARD_STEPS - 1 ? 'Continuer' : submitting ? 'Création…' : 'Créer ma boutique'}
            </CockpitButton>
          </>
        }
      >
        {step === 0 && (
          <StepName
            name={answers.name}
            slug={slug}
            slugEdited={answers.slugEdited}
            check={check}
            pending={pending}
            failed={failed}
            onRetry={retry}
            serverError={nameError}
            onChange={(patch) => {
              if (patch.name !== undefined) setNameError(null);
              update(patch);
            }}
          />
        )}
        {step === 1 && <StepSells sells={answers.sells} onChange={(sells) => update({ sells })} />}
        {step === 2 && (
          <StepTheme
            theme={answers.theme}
            recommended={recommendTheme(answers.sells)}
            name={name || 'Votre boutique'}
            slug={slug}
            text={text}
            onChange={(theme) => update({ theme, themeTouched: true })}
          />
        )}
        {step === 3 && (
          <StepNumbers
            whatsapp={answers.whatsapp}
            wave={answers.wave}
            sameNumber={answers.sameNumber}
            errors={phoneErrors}
            onChange={(patch) => {
              setPhoneErrors({});
              update(patch);
            }}
          />
        )}
      </WizardLayout>
    </form>
  );
}

// Réponses de la démo (page de présentation) passées dans l'adresse : gardées
// dans l'onglet dès l'arrivée, avant toute redirection (la connexion d'abord,
// si besoin), puis retirées de l'adresse. history.replaceState et non
// router.replace : nettoyer l'adresse ne doit jamais annuler la redirection
// vers /connexion décidée par la page (ce composant peut s'afficher après elle).
function SeedFromUrl() {
  const params = useSearchParams();
  const { seed } = useWizardAnswers();
  useEffect(() => {
    if (!['nom', 'vend', 'theme'].some((key) => params.has(key))) return;
    seed(parseSeed(params));
    window.history.replaceState(null, '', '/devenir-vendeur');
  }, [params, seed]);
  return null;
}

const DevenirVendeurPage = () => {
  const router = useRouter();
  const { isLoading: sessionLoading, isAuthenticated, user } = useSession();
  const { vendor, isLoading: vendorLoading } = useVendor();
  const [created, setCreated] = useState<Created | null>(null);

  // Cette page suppose une session : /connexion est la seule entrée, et y
  // renvoie ensuite. Arrivé ici sans session (favori, lien partagé), on passe
  // d'abord par la connexion.
  useEffect(() => {
    if (!sessionLoading && !isAuthenticated) {
      router.replace('/connexion?next=/devenir-vendeur');
    }
  }, [sessionLoading, isAuthenticated, router]);

  // Déjà une boutique : le tableau de bord. Pas pendant l'écran de fin, qui
  // suit justement la création.
  useEffect(() => {
    if (!created && !sessionLoading && !vendorLoading && isAuthenticated && vendor) {
      router.replace(appUrl('/vendeur'));
    }
  }, [created, sessionLoading, vendorLoading, isAuthenticated, vendor, router]);

  // useSearchParams demande un Suspense pour le rendu statique (next build).
  const seedFromUrl = (
    <Suspense fallback={null}>
      <SeedFromUrl />
    </Suspense>
  );

  if (created) return <Done {...created} />;

  if (sessionLoading || !isAuthenticated || vendorLoading || vendor) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-cockpit-surface">
        {seedFromUrl}
        <Loader2 aria-label="Chargement" className="h-6 w-6 text-cockpit-on-surface-variant motion-safe:animate-spin" />
      </div>
    );
  }

  return (
    <>
      {seedFromUrl}
      <Wizard firstName={user?.first_name ?? ''} onCreated={setCreated} />
    </>
  );
};

export default DevenirVendeurPage;
