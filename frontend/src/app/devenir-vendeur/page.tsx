'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, ArrowRight, Check, ImageIcon, Loader2 } from 'lucide-react';
import PlanSelector from '@/src/components/vendeur/PlanSelector';
import { useSession } from '@/src/hooks/useSession';
import { useVendor } from '@/src/hooks/useVendor';
import { usePlans, type BillingPeriod, type PlanCode } from '@/src/hooks/usePlans';
import { apiClient } from '@/src/lib/apiClient';
import { extractErrorMessage } from '@/src/lib/errors';
import { appUrl, mainSiteUrl } from '@/src/lib/shopUrl';

const cockpitInputClass =
  'w-full h-11 px-4 text-sm bg-white border border-cockpit-outline-variant/50 rounded-lg outline-none focus:border-cockpit-primary-container focus:ring-2 focus:ring-cockpit-primary-container/15 transition-colors font-cockpit-body text-cockpit-on-surface placeholder:text-cockpit-on-surface-variant/60';
const cockpitLabelClass = 'block text-sm font-medium text-cockpit-on-surface mb-1.5 font-cockpit-body';

const STEPS = ['Identité', 'Visuels', 'Paiement'] as const;

/* ---------- Standalone header ---------- */

function StandaloneHeader() {
  return (
    <header className="border-b border-cockpit-outline-variant/20 bg-cockpit-surface-lowest">
      <div className="max-w-5xl mx-auto px-6 h-16 flex items-center justify-between">
        <Link href={mainSiteUrl('/')} className="flex items-center gap-1.5">
          <Image src="/zayan_logo.png" alt="Zayan" width={120} height={32} className="object-contain h-6 w-auto" priority />
        </Link>
        <Link href="/connexion" className="text-sm font-semibold text-cockpit-on-surface-variant hover:text-cockpit-on-surface transition-colors">
          Déjà un compte ?
        </Link>
      </div>
    </header>
  );
}

/* ---------- Step indicator ---------- */

function StepIndicator({ current }: { current: number }) {
  return (
    <div className="mb-8">
      <div className="flex items-center justify-between">
        {STEPS.map((label, i) => {
          const done = i < current;
          const active = i === current;
          return (
            <div key={label} className="flex flex-1 items-center last:flex-none">
              <div className="flex items-center gap-2">
                <span
                  className={`flex h-8 w-8 items-center justify-center rounded-full border text-sm font-semibold transition-colors font-cockpit-body ${
                    done
                      ? 'border-cockpit-primary-container bg-cockpit-primary-container text-white'
                      : active
                        ? 'border-cockpit-primary-container text-cockpit-primary-container'
                        : 'border-cockpit-outline-variant/50 text-cockpit-on-surface-variant'
                  }`}
                >
                  {done ? <Check className="h-4 w-4" /> : i + 1}
                </span>
                <span className={`hidden text-sm font-medium sm:block font-cockpit-body ${active || done ? 'text-cockpit-on-surface' : 'text-cockpit-on-surface-variant'}`}>
                  {label}
                </span>
              </div>
              {i < STEPS.length - 1 && (
                <span className={`mx-3 h-px flex-1 ${done ? 'bg-cockpit-primary-container' : 'bg-cockpit-outline-variant/30'}`} />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ---------- Image picker ---------- */

function ImagePicker({
  id, label, hint, shape, file, onChange, required,
}: {
  id: string;
  label: string;
  hint: string;
  shape: 'circle' | 'wide';
  file: File | null;
  onChange: (f: File | null) => void;
  required?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const preview = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  return (
    <div>
      <label htmlFor={id} className={cockpitLabelClass}>
        {label} {required ? <span className="text-cockpit-error">*</span> : <span className="font-normal text-cockpit-on-surface-variant">(optionnel)</span>}
      </label>
      <div className="flex items-center gap-4">
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className={`relative flex shrink-0 items-center justify-center overflow-hidden border border-dashed border-cockpit-outline-variant/50 bg-cockpit-surface-low text-cockpit-on-surface-variant transition-colors hover:border-cockpit-primary-container ${
            shape === 'circle' ? 'h-20 w-20 rounded-full' : 'h-20 w-36 rounded-lg'
          }`}
        >
          {preview ? (
            <Image src={preview} alt="" fill className="object-cover" unoptimized />
          ) : (
            <ImageIcon className="h-6 w-6" />
          )}
        </button>
        <div className="min-w-0 text-sm text-cockpit-on-surface-variant font-cockpit-body">
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="font-semibold text-cockpit-primary-container hover:underline"
          >
            {file ? 'Changer' : 'Choisir un fichier'}
          </button>
          {file && (
            <button type="button" onClick={() => onChange(null)} className="ml-3 hover:underline">
              Retirer
            </button>
          )}
          <p className="mt-1 text-xs">{hint}</p>
        </div>
      </div>
      <input
        ref={inputRef}
        id={id}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => onChange(e.target.files?.[0] ?? null)}
      />
    </div>
  );
}

/* ---------- Onboarding wizard ---------- */

function OnboardingWizard({
  firstName, plan, billing, planName, onChangePlan,
}: {
  firstName: string;
  plan: PlanCode;
  billing: BillingPeriod;
  planName: string;
  onChangePlan: () => void;
}) {
  const router = useRouter();
  const { refresh: refreshVendor } = useVendor();

  const [step, setStep] = useState(0);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [logo, setLogo] = useState<File | null>(null);
  const [banner, setBanner] = useState<File | null>(null);
  const [waveNumber, setWaveNumber] = useState('');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [sameNumber, setSameNumber] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cleanPhone = (v: string) => v.replace(/[\s.-]/g, '');
  const effectiveWhatsapp = sameNumber ? waveNumber : whatsappNumber;

  const stepValid = [
    name.trim().length >= 2 && description.trim().length >= 10,
    Boolean(logo),
    cleanPhone(waveNumber).length >= 9 && cleanPhone(effectiveWhatsapp).length >= 9,
  ][step];

  const handleSubmit = async () => {
    setError(null);
    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append('name', name.trim());
      fd.append('description', description.trim());
      if (logo) fd.append('logo', logo);
      if (banner) fd.append('banner', banner);
      fd.append('wave_number', cleanPhone(waveNumber));
      fd.append('whatsapp_number', cleanPhone(effectiveWhatsapp));
      fd.append('plan', plan);
      fd.append('plan_billing_period', billing);
      await apiClient.post('/vendors/', fd);
      await refreshVendor();
      router.replace(appUrl('/vendeur'));
    } catch (err) {
      setError(extractErrorMessage(err, 'Une erreur est survenue lors de la création de votre boutique.'));
      setSubmitting(false);
    }
  };

  const next = () => {
    if (step < STEPS.length - 1) setStep((s) => s + 1);
    else void handleSubmit();
  };

  return (
    <div className="mx-auto max-w-xl font-cockpit-body">
      <p className="text-sm text-cockpit-on-surface-variant">Bonjour {firstName || 'et bienvenue'} 👋</p>
      <h2 className="mt-1 font-cockpit-display text-2xl font-bold text-cockpit-on-surface">Créons votre boutique</h2>
      <p className="mt-1 text-sm text-cockpit-on-surface-variant">Trois étapes rapides. Vous pourrez tout modifier plus tard.</p>

      <p className="mt-3 text-sm text-cockpit-on-surface-variant">
        Offre&nbsp;: <span className="font-semibold text-cockpit-on-surface">{planName}</span>
        <span className="mx-1.5">·</span>
        {plan === 'DIANKH_BI'
          ? 'inscription unique + 6% par vente'
          : `${billing === 'YEAR' ? 'annuel' : 'mensuel'} · 7 j d’essai`}
        <button type="button" onClick={onChangePlan} className="ml-2 font-semibold text-cockpit-primary-container hover:underline">
          Modifier
        </button>
      </p>

      <div className="mt-8 rounded-2xl border border-cockpit-outline-variant/30 bg-cockpit-surface-lowest p-6 md:p-8 shadow-sm">
        <StepIndicator current={step} />

        {step === 0 && (
          <div className="space-y-4">
            <div>
              <label htmlFor="shop-name" className={cockpitLabelClass}>
                Nom de la boutique <span className="text-cockpit-error">*</span>
              </label>
              <input
                id="shop-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex : Awa Cosmetics"
                className={cockpitInputClass}
                autoFocus
              />
            </div>
            <div>
              <label htmlFor="shop-desc" className={cockpitLabelClass}>
                Description courte <span className="text-cockpit-error">*</span>
              </label>
              <textarea
                id="shop-desc"
                value={description}
                onChange={(e) => setDescription(e.target.value.slice(0, 200))}
                rows={3}
                placeholder="Présentez votre boutique en une phrase ou deux."
                className={`${cockpitInputClass} h-auto resize-none py-2`}
              />
              <p className="mt-1 text-right text-xs text-cockpit-on-surface-variant">{description.length}/200</p>
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-6">
            <ImagePicker
              id="shop-logo"
              label="Logo de la boutique"
              hint="Carré, format JPG ou PNG. Visible partout sur Zayan."
              shape="circle"
              file={logo}
              onChange={setLogo}
              required
            />
            <ImagePicker
              id="shop-banner"
              label="Bannière"
              hint="Image large affichée en haut de votre boutique."
              shape="wide"
              file={banner}
              onChange={setBanner}
            />
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <div>
              <label htmlFor="wave-number" className={cockpitLabelClass}>
                Numéro Wave <span className="text-cockpit-error">*</span>
              </label>
              <input
                id="wave-number"
                type="tel"
                value={waveNumber}
                onChange={(e) => setWaveNumber(e.target.value)}
                placeholder="77 123 45 67"
                className={cockpitInputClass}
                autoFocus
              />
              <p className="mt-1 text-xs text-cockpit-on-surface-variant">C’est sur ce numéro que les acheteurs vous paient.</p>
            </div>
            <label className="flex items-center gap-2 text-sm text-cockpit-on-surface-variant">
              <input
                type="checkbox"
                checked={sameNumber}
                onChange={(e) => setSameNumber(e.target.checked)}
                className="h-4 w-4 accent-cockpit-primary-container"
              />
              Mon numéro WhatsApp est le même
            </label>
            {!sameNumber && (
              <div>
                <label htmlFor="whatsapp-number" className={cockpitLabelClass}>
                  Numéro WhatsApp <span className="text-cockpit-error">*</span>
                </label>
                <input
                  id="whatsapp-number"
                  type="tel"
                  value={whatsappNumber}
                  onChange={(e) => setWhatsappNumber(e.target.value)}
                  placeholder="77 123 45 67"
                  className={cockpitInputClass}
                />
                <p className="mt-1 text-xs text-cockpit-on-surface-variant">Vous recevrez vos commandes ici.</p>
              </div>
            )}
          </div>
        )}

        {error && <p className="mt-4 text-sm text-cockpit-error">{error}</p>}

        <div className="mt-8 flex items-center justify-between">
          <button
            type="button"
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            disabled={step === 0 || submitting}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-cockpit-on-surface-variant transition-colors hover:text-cockpit-on-surface disabled:invisible"
          >
            <ArrowLeft className="h-4 w-4" />
            Retour
          </button>
          <button
            type="button"
            onClick={next}
            disabled={!stepValid || submitting}
            className="inline-flex items-center gap-2 rounded-full bg-cockpit-primary-container px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-cockpit-primary disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting ? (
              <><Loader2 className="h-4 w-4 animate-spin" /> Création...</>
            ) : step === STEPS.length - 1 ? (
              <>Créer ma boutique <Check className="h-4 w-4" /></>
            ) : (
              <>Continuer <ArrowRight className="h-4 w-4" /></>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ---------- Page ---------- */

const DevenirVendeurPage = () => {
  const router = useRouter();
  const { isLoading: sessionLoading, isAuthenticated, user } = useSession();
  const { vendor, isLoading: vendorLoading } = useVendor();
  const { plans, isLoading: plansLoading } = usePlans();
  const [choice, setChoice] = useState<{ plan: PlanCode; billing: BillingPeriod } | null>(null);

  // This page assumes the visitor is already signed in — /connexion is the
  // one entry point that handles Google sign-in and sends a not-yet-onboarded
  // vendor on here. Landing here signed out (a stale bookmark, a shared
  // link) sends them to sign in first, then straight back to pick up where
  // they left off.
  useEffect(() => {
    if (!sessionLoading && !isAuthenticated) {
      router.replace('/connexion?next=/devenir-vendeur');
    }
  }, [sessionLoading, isAuthenticated, router]);

  // Already a vendor → straight to the dashboard.
  useEffect(() => {
    if (!sessionLoading && !vendorLoading && isAuthenticated && vendor) {
      router.replace(appUrl('/vendeur'));
    }
  }, [sessionLoading, vendorLoading, isAuthenticated, vendor, router]);

  const loading = sessionLoading || !isAuthenticated || (isAuthenticated && vendorLoading);
  const chosenPlanName = choice ? plans.find((p) => p.code === choice.plan)?.name ?? choice.plan : '';

  let body: React.ReactNode;
  if (loading || (isAuthenticated && vendor)) {
    body = (
      <div className="flex justify-center py-16">
        <Loader2 className="h-6 w-6 animate-spin text-cockpit-on-surface-variant" />
      </div>
    );
  } else if (!choice) {
    body = plansLoading ? (
      <div className="flex justify-center py-16">
        <Loader2 className="h-6 w-6 animate-spin text-cockpit-on-surface-variant" />
      </div>
    ) : (
      <div className="mx-auto max-w-5xl">
        <PlanSelector plans={plans} onSelect={(plan, billing) => setChoice({ plan, billing })} />
      </div>
    );
  } else {
    body = (
      <OnboardingWizard
        firstName={user?.first_name ?? ''}
        plan={choice.plan}
        billing={choice.billing}
        planName={chosenPlanName}
        onChangePlan={() => setChoice(null)}
      />
    );
  }

  return (
    <div className="min-h-screen bg-cockpit-surface font-cockpit-body">
      <StandaloneHeader />
      <section className="py-12 md:py-16">
        <div className="max-w-5xl mx-auto px-6">{body}</div>
      </section>
    </div>
  );
};

export default DevenirVendeurPage;
