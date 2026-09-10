'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { ArrowLeft, ArrowRight, Check, ImageIcon, Loader2, Rocket, ShieldCheck, Store, Wallet } from 'lucide-react';
import { AnimatePresence } from 'framer-motion';
import PageHeader from '@/src/components/PageHeader';
import GoogleSignInButton from '@/src/components/auth/GoogleSignInButton';
import AuthLoadingScreen from '@/src/components/auth/AuthLoadingScreen';
import PlanSelector from '@/src/components/vendeur/PlanSelector';
import { useSession } from '@/src/hooks/useSession';
import { useVendor } from '@/src/hooks/useVendor';
import { usePlans, type BillingPeriod, type PlanCode } from '@/src/hooks/usePlans';
import { apiClient } from '@/src/lib/apiClient';
import { extractErrorMessage } from '@/src/lib/errors';
import { inputClass, labelClass } from '@/src/lib/formStyles';

const STEPS = ['Identité', 'Visuels', 'Paiement'] as const;

const SELLING_POINTS = [
  { icon: Rocket, title: 'En ligne en 2 minutes', text: 'Pas de validation, pas d’attente. Votre boutique est visible dès la création.' },
  { icon: Wallet, title: 'Paiements directs', text: 'Les acheteurs vous règlent sur votre numéro Wave. Zayan ne touche pas à votre argent.' },
  { icon: ShieldCheck, title: 'Commandes sur WhatsApp', text: 'Chaque commande vous arrive directement sur votre WhatsApp, prête à préparer.' },
];

/* ---------- Intro / sign-up ---------- */

function IntroScreen({ onCredential, error }: { onCredential: (c: string) => void; error: string | null }) {
  return (
    <div className="grid gap-10 md:grid-cols-2 md:gap-14 items-center">
      <div>
        <span className="inline-flex items-center gap-2 rounded-full bg-rose-brand/10 px-3 py-1 text-xs font-semibold text-rose-brand">
          <Store className="h-3.5 w-3.5" />
          Espace vendeur
        </span>
        <h2 className="mt-4 text-3xl font-bold leading-tight text-foreground md:text-[34px]">
          Vendez vos produits sur Zayan
        </h2>
        <p className="mt-3 text-body">
          Créez votre boutique gratuitement et commencez à recevoir des commandes dès aujourd’hui.
          Connectez-vous avec Google pour démarrer.
        </p>

        <div className="mt-8">
          <GoogleSignInButton onCredential={onCredential} text="signup_with" width={320} />
          {error && <p className="mt-3 text-sm text-discount">{error}</p>}
          <p className="mt-3 text-xs text-body">
            En continuant, vous acceptez les conditions d’utilisation de Zayan.
          </p>
        </div>
      </div>

      <ul className="space-y-5 rounded-2xl border border-[#eee] bg-[#fafafa] p-6 md:p-8">
        {SELLING_POINTS.map(({ icon: Icon, title, text }) => (
          <li key={title} className="flex gap-4">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-brand/10 text-rose-brand">
              <Icon className="h-5 w-5" />
            </span>
            <div>
              <p className="font-semibold text-foreground">{title}</p>
              <p className="text-sm text-body">{text}</p>
            </div>
          </li>
        ))}
      </ul>
    </div>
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
                  className={`flex h-8 w-8 items-center justify-center rounded-full border text-sm font-semibold transition-colors ${
                    done
                      ? 'border-rose-brand bg-rose-brand text-white'
                      : active
                        ? 'border-rose-brand text-rose-brand'
                        : 'border-[#ddd] text-body'
                  }`}
                >
                  {done ? <Check className="h-4 w-4" /> : i + 1}
                </span>
                <span className={`hidden text-sm font-medium sm:block ${active || done ? 'text-foreground' : 'text-body'}`}>
                  {label}
                </span>
              </div>
              {i < STEPS.length - 1 && (
                <span className={`mx-3 h-px flex-1 ${done ? 'bg-rose-brand' : 'bg-[#e0e0e0]'}`} />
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
      <label htmlFor={id} className={labelClass}>
        {label} {required ? <span className="text-discount">*</span> : <span className="font-normal text-body">(optionnel)</span>}
      </label>
      <div className="flex items-center gap-4">
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className={`relative flex shrink-0 items-center justify-center overflow-hidden border border-dashed border-[#ccc] bg-[#fafafa] text-body transition-colors hover:border-rose-brand ${
            shape === 'circle' ? 'h-20 w-20 rounded-full' : 'h-20 w-36 rounded-lg'
          }`}
        >
          {preview ? (
            <Image src={preview} alt="" fill className="object-cover" unoptimized />
          ) : (
            <ImageIcon className="h-6 w-6" />
          )}
        </button>
        <div className="min-w-0 text-sm text-body">
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="font-semibold text-rose-brand hover:underline"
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
      router.replace('/vendeur');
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
    <div className="mx-auto max-w-xl">
      <p className="text-sm text-body">Bonjour {firstName || 'et bienvenue'} 👋</p>
      <h2 className="mt-1 text-2xl font-bold text-foreground">Créons votre boutique</h2>
      <p className="mt-1 text-sm text-body">Trois étapes rapides. Vous pourrez tout modifier plus tard.</p>

      <p className="mt-3 text-sm text-body">
        Offre&nbsp;: <span className="font-semibold text-foreground">{planName}</span>
        <span className="mx-1.5">·</span>
        {plan === 'DIANKH_BI'
          ? 'inscription unique + 6% par vente'
          : `${billing === 'YEAR' ? 'annuel' : 'mensuel'} · 7 j d’essai`}
        <button type="button" onClick={onChangePlan} className="ml-2 font-semibold text-rose-brand hover:underline">
          Modifier
        </button>
      </p>

      <div className="mt-8 rounded-2xl border border-[#eee] bg-white p-6 md:p-8">
        <StepIndicator current={step} />

        {step === 0 && (
          <div className="space-y-4">
            <div>
              <label htmlFor="shop-name" className={labelClass}>
                Nom de la boutique <span className="text-discount">*</span>
              </label>
              <input
                id="shop-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex : Awa Cosmetics"
                className={inputClass}
                autoFocus
              />
            </div>
            <div>
              <label htmlFor="shop-desc" className={labelClass}>
                Description courte <span className="text-discount">*</span>
              </label>
              <textarea
                id="shop-desc"
                value={description}
                onChange={(e) => setDescription(e.target.value.slice(0, 200))}
                rows={3}
                placeholder="Présentez votre boutique en une phrase ou deux."
                className={`${inputClass} h-auto resize-none py-2`}
              />
              <p className="mt-1 text-right text-xs text-body">{description.length}/200</p>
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
              <label htmlFor="wave-number" className={labelClass}>
                Numéro Wave <span className="text-discount">*</span>
              </label>
              <input
                id="wave-number"
                type="tel"
                value={waveNumber}
                onChange={(e) => setWaveNumber(e.target.value)}
                placeholder="77 123 45 67"
                className={inputClass}
                autoFocus
              />
              <p className="mt-1 text-xs text-body">C’est sur ce numéro que les acheteurs vous paient.</p>
            </div>
            <label className="flex items-center gap-2 text-sm text-body">
              <input
                type="checkbox"
                checked={sameNumber}
                onChange={(e) => setSameNumber(e.target.checked)}
                className="h-4 w-4 accent-rose-brand"
              />
              Mon numéro WhatsApp est le même
            </label>
            {!sameNumber && (
              <div>
                <label htmlFor="whatsapp-number" className={labelClass}>
                  Numéro WhatsApp <span className="text-discount">*</span>
                </label>
                <input
                  id="whatsapp-number"
                  type="tel"
                  value={whatsappNumber}
                  onChange={(e) => setWhatsappNumber(e.target.value)}
                  placeholder="77 123 45 67"
                  className={inputClass}
                />
                <p className="mt-1 text-xs text-body">Vous recevrez vos commandes ici.</p>
              </div>
            )}
          </div>
        )}

        {error && <p className="mt-4 text-sm text-discount">{error}</p>}

        <div className="mt-8 flex items-center justify-between">
          <button
            type="button"
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            disabled={step === 0 || submitting}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-body transition-colors hover:text-foreground disabled:invisible"
          >
            <ArrowLeft className="h-4 w-4" />
            Retour
          </button>
          <button
            type="button"
            onClick={next}
            disabled={!stepValid || submitting}
            className="inline-flex items-center gap-2 rounded-full bg-rose-brand px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-rose-brand-dark disabled:cursor-not-allowed disabled:opacity-50"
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
  const { isLoading: sessionLoading, isAuthenticated, user, loginWithGoogle } = useSession();
  const { vendor, isLoading: vendorLoading } = useVendor();
  const { plans, isLoading: plansLoading } = usePlans();
  const [authError, setAuthError] = useState<string | null>(null);
  const [choice, setChoice] = useState<{ plan: PlanCode; billing: BillingPeriod } | null>(null);
  // Full-screen splash shown from the moment Google returns a credential until
  // we've loaded the user's context and know where to send them.
  const [authenticating, setAuthenticating] = useState(false);

  // Already a vendor → straight to the dashboard.
  useEffect(() => {
    if (!sessionLoading && !vendorLoading && isAuthenticated && vendor) {
      router.replace('/vendeur');
    }
  }, [sessionLoading, vendorLoading, isAuthenticated, vendor, router]);

  // Drop the splash once the onboarding data is ready. If they already have a
  // shop the redirect effect above is taking them to /vendeur — keep the
  // splash up until that navigation unmounts the page.
  useEffect(() => {
    if (!authenticating || vendor) return;
    if (isAuthenticated && !vendorLoading && !plansLoading) {
      const t = setTimeout(() => setAuthenticating(false), 600); // avoid a flash
      return () => clearTimeout(t);
    }
  }, [authenticating, isAuthenticated, vendorLoading, plansLoading, vendor]);

  const handleCredential = async (credential: string) => {
    setAuthError(null);
    setAuthenticating(true);
    try {
      const { needsOnboarding } = await loginWithGoogle(credential);
      if (!needsOnboarding) {
        router.replace('/vendeur'); // splash stays until navigation
      }
      // else: the splash clears via the effect above → plan selection.
    } catch (err) {
      setAuthenticating(false);
      setAuthError(extractErrorMessage(err, 'La connexion Google a échoué. Réessayez.'));
    }
  };

  const loading = sessionLoading || (isAuthenticated && vendorLoading);
  const chosenPlanName = choice ? plans.find((p) => p.code === choice.plan)?.name ?? choice.plan : '';

  let body: React.ReactNode;
  if (loading || (isAuthenticated && vendor)) {
    body = (
      <div className="flex justify-center py-16">
        <Loader2 className="h-6 w-6 animate-spin text-body" />
      </div>
    );
  } else if (!isAuthenticated) {
    body = (
      <div className="mx-auto max-w-4xl">
        <IntroScreen onCredential={handleCredential} error={authError} />
      </div>
    );
  } else if (!choice) {
    body = plansLoading ? (
      <div className="flex justify-center py-16">
        <Loader2 className="h-6 w-6 animate-spin text-body" />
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
    <>
      <PageHeader title="Devenir vendeur" />
      <section className="py-12 md:py-16">
        <div className="container mx-auto px-4">{body}</div>
      </section>
      <AnimatePresence>{authenticating && <AuthLoadingScreen key="auth-splash" />}</AnimatePresence>
    </>
  );
};

export default DevenirVendeurPage;
