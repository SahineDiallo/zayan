'use client';
// Inscription et connexion par e-mail (spec D2 §2.1), en secours de Google :
// inscription → code reçu par e-mail ; connexion ; mot de passe oublié → code
// et nouveau mot de passe. Le serveur ne dit jamais si une adresse est inscrite.

import { useEffect, useId, useRef, useState } from 'react';
import { Eye, EyeOff, Loader2 } from 'lucide-react';
import CodeInput from '@/src/components/auth/CodeInput';
import { CockpitButton } from '@/src/components/cockpit/Button';
import { cockpitInputClass, cockpitLabelClass } from '@/src/components/cockpit/Input';
import { useSession, type GoogleAuthResult } from '@/src/hooks/useSession';
import { ApiError } from '@/src/lib/apiClient';
import { extractErrorMessage } from '@/src/lib/errors';

type Mode = 'signup' | 'verify' | 'login' | 'forgot' | 'reset';
type FieldErrors = Partial<Record<'first_name' | 'email' | 'password' | 'code', string>>;

const RESEND_DELAY = 60_000;
const inputClass = `${cockpitInputClass} h-11 focus:ring-[3px] focus:ring-cockpit-primary-container/25`;

/** « a…@exemple.sn » : assez pour reconnaître son adresse, sans l'afficher en entier. */
function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  return domain ? `${local.charAt(0)}…@${domain}` : email;
}

function readFieldErrors(error: unknown): FieldErrors {
  if (!(error instanceof ApiError) || !error.body || typeof error.body !== 'object') return {};
  const body = error.body as Record<string, unknown>;
  const first = (value: unknown) => (Array.isArray(value) ? String(value[0]) : typeof value === 'string' ? value : undefined);
  const fields: FieldErrors = {};
  for (const key of ['first_name', 'email', 'password'] as const) {
    const message = first(body[key]);
    if (message) fields[key] = message;
  }
  if (typeof body.code === 'string' && typeof body.detail === 'string') fields.code = body.detail;
  return fields;
}

function Field({
  id,
  label,
  error,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label htmlFor={id} className={cockpitLabelClass}>
        {label}
      </label>
      {children}
      {error && (
        <p id={`${id}-erreur`} className="mt-1.5 text-xs text-cockpit-error">
          {error}
        </p>
      )}
    </div>
  );
}

function PasswordInput({
  id,
  value,
  onChange,
  autoComplete,
  error,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: 'new-password' | 'current-password';
  error?: string;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <input
        id={id}
        type={visible ? 'text' : 'password'}
        autoComplete={autoComplete}
        required
        minLength={autoComplete === 'new-password' ? 8 : undefined}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-erreur` : undefined}
        className={`${inputClass} pr-11`}
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
        aria-pressed={visible}
        className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-lg text-cockpit-on-surface-variant hover:text-cockpit-on-surface focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-cockpit-primary-container"
      >
        {visible ? <EyeOff className="h-4 w-4" aria-hidden /> : <Eye className="h-4 w-4" aria-hidden />}
      </button>
    </div>
  );
}

const linkClass =
  'font-semibold text-cockpit-primary-container underline-offset-2 hover:underline focus-visible:rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cockpit-primary-container disabled:text-cockpit-on-surface-variant disabled:no-underline';

export default function EmailAuthForm({
  initialMode,
  onSignedIn,
}: {
  initialMode: 'signup' | 'login';
  onSignedIn: (result: GoogleAuthResult) => void;
}) {
  const id = useId();
  const session = useSession();
  const [mode, setMode] = useState<Mode>(initialMode);
  const [firstName, setFirstName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<FieldErrors>({});
  const [resendAt, setResendAt] = useState(0);
  const [now, setNow] = useState(0);
  const focusRef = useRef<HTMLInputElement>(null);
  const firstRender = useRef(true);

  // À chaque changement d'étape, le curseur va au premier champ de l'étape.
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    focusRef.current?.focus();
  }, [mode]);

  useEffect(() => {
    if (!resendAt) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [resendAt]);
  const waitSeconds = Math.max(0, Math.ceil((resendAt - now) / 1000));

  const go = (next: Mode) => {
    setError(null);
    setFields({});
    setCode('');
    setMode(next);
  };
  const startCountdown = () => {
    const t = Date.now();
    setNow(t);
    setResendAt(t + RESEND_DELAY);
  };

  const run = async (action: () => Promise<void>, fallback: string) => {
    setBusy(true);
    setError(null);
    setFields({});
    try {
      await action();
    } catch (err) {
      const found = readFieldErrors(err);
      setFields(found);
      if (Object.keys(found).length === 0) setError(extractErrorMessage(err, fallback));
    } finally {
      setBusy(false);
    }
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    const cleanEmail = email.trim();
    if (mode === 'signup') {
      void run(async () => {
        await session.signupWithEmail(firstName.trim(), cleanEmail, password);
        startCountdown();
        go('verify');
      }, 'L’inscription n’a pas abouti. Réessayez.');
    } else if (mode === 'verify') {
      void run(async () => onSignedIn(await session.verifyEmail(cleanEmail, code)), 'Ce code n’a pas pu être vérifié.');
    } else if (mode === 'login') {
      void run(async () => onSignedIn(await session.loginWithEmail(cleanEmail, password)), 'La connexion a échoué. Réessayez.');
    } else if (mode === 'forgot') {
      void run(async () => {
        await session.requestPasswordReset(cleanEmail);
        startCountdown();
        setPassword('');
        go('reset');
      }, 'La demande n’a pas abouti. Réessayez.');
    } else {
      void run(
        async () => onSignedIn(await session.confirmPasswordReset(cleanEmail, code, password)),
        'Le mot de passe n’a pas pu être changé.',
      );
    }
  };

  const resend = () =>
    run(async () => {
      await session.resendCode(email.trim(), mode === 'verify' ? 'verify' : 'reset');
      startCountdown();
    }, 'Le code n’a pas pu être renvoyé.');

  const submitLabel = {
    signup: 'Créer mon compte',
    verify: 'Valider',
    login: 'Se connecter',
    forgot: 'Recevoir un code',
    reset: 'Changer le mot de passe',
  }[mode];
  const describe = (key: keyof FieldErrors) => (fields[key] ? `${id}-${key}-erreur` : undefined);

  return (
    <form onSubmit={submit} noValidate={false} className="space-y-4">
      {(mode === 'verify' || mode === 'reset') && (
        <div>
          <h2 className="font-cockpit-display text-lg font-bold text-cockpit-on-surface">
            {mode === 'verify' ? 'Vérifiez votre adresse' : 'Choisissez un nouveau mot de passe'}
          </h2>
          <p className="mt-1 text-sm text-cockpit-on-surface-variant">
            Entrez le code envoyé à <span className="font-semibold text-cockpit-on-surface">{maskEmail(email.trim())}</span>.
            Il est valable 15&nbsp;minutes.
          </p>
        </div>
      )}
      {mode === 'forgot' && (
        <div>
          <h2 className="font-cockpit-display text-lg font-bold text-cockpit-on-surface">Mot de passe oublié</h2>
          <p className="mt-1 text-sm text-cockpit-on-surface-variant">
            Indiquez votre e-mail&nbsp;: vous recevrez un code pour choisir un nouveau mot de passe.
          </p>
        </div>
      )}

      {mode === 'signup' && (
        <Field id={`${id}-first_name`} label="Prénom" error={fields.first_name}>
          <input
            id={`${id}-first_name`}
            autoComplete="given-name"
            required
            maxLength={150}
            value={firstName}
            onChange={(event) => setFirstName(event.target.value)}
            aria-invalid={fields.first_name ? true : undefined}
            aria-describedby={describe('first_name')}
            className={inputClass}
          />
        </Field>
      )}

      {(mode === 'signup' || mode === 'login' || mode === 'forgot') && (
        <Field id={`${id}-email`} label="E-mail" error={fields.email}>
          <input
            ref={mode === 'forgot' ? focusRef : undefined}
            id={`${id}-email`}
            type="email"
            autoComplete="email"
            required
            maxLength={254}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            aria-invalid={fields.email ? true : undefined}
            aria-describedby={describe('email')}
            className={inputClass}
          />
        </Field>
      )}

      {(mode === 'verify' || mode === 'reset') && (
        <CodeInput id={`${id}-code`} value={code} onChange={setCode} error={fields.code} inputRef={focusRef} />
      )}

      {(mode === 'signup' || mode === 'login' || mode === 'reset') && (
        <Field
          id={`${id}-password`}
          label={mode === 'reset' ? 'Nouveau mot de passe' : 'Mot de passe'}
          error={fields.password}
        >
          <PasswordInput
            id={`${id}-password`}
            value={password}
            onChange={setPassword}
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            error={fields.password}
          />
          {mode !== 'login' && !fields.password && (
            <p className="mt-1.5 text-xs text-cockpit-on-surface-variant">8&nbsp;caractères au moins.</p>
          )}
        </Field>
      )}

      {error && (
        <p role="alert" className="rounded-lg bg-cockpit-error-container px-3 py-2 text-sm text-cockpit-error">
          {error}
        </p>
      )}

      <CockpitButton type="submit" className="h-11 w-full" disabled={busy}>
        {busy && <Loader2 className="animate-spin" aria-hidden />}
        {submitLabel}
      </CockpitButton>

      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-sm">
        {mode === 'login' && (
          <button type="button" className={linkClass} onClick={() => go('forgot')}>
            Mot de passe oublié&#8239;?
          </button>
        )}
        {(mode === 'verify' || mode === 'reset') && (
          <>
            <button type="button" className={linkClass} onClick={() => void resend()} disabled={busy || waitSeconds > 0}>
              {waitSeconds > 0 ? `Renvoyer le code (${waitSeconds} s)` : 'Renvoyer le code'}
            </button>
            <button type="button" className={linkClass} onClick={() => go(mode === 'verify' ? 'signup' : 'forgot')}>
              Modifier l’adresse
            </button>
            {/* Les limites d'envoi ne se disent pas (elles diraient qui est inscrit) : on explique quoi faire. */}
            <p className="basis-full text-xs text-cockpit-on-surface-variant">
              Rien reçu&#8239;? Regardez dans vos courriers indésirables. Après cinq envois, attendez une heure avant d’en demander un autre.
            </p>
          </>
        )}
        {mode === 'forgot' && (
          <button type="button" className={linkClass} onClick={() => go('login')}>
            Retour à la connexion
          </button>
        )}
      </div>
    </form>
  );
}
