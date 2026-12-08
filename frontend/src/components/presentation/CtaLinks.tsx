// Les deux actions de la page de présentation : s'inscrire, écrire sur WhatsApp.
// `tone` : « light » sur fond clair, « dark » sur les sections sombres,
// « outline » pour un bouton secondaire (cartes des tarifs).

import { MessageCircle } from 'lucide-react';
import { SIGNUP_URL, WHATSAPP_URL } from '@/src/lib/presentation';

type Tone = 'light' | 'dark' | 'outline';

const BASE =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-6 text-[15px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2';

export function SignupLink({
  tone = 'light',
  label = 'Créer ma boutique',
  className = '',
  href = SIGNUP_URL,
}: {
  tone?: Tone;
  label?: string;
  className?: string;
  /** La démo y ajoute les réponses déjà données (lib/onboarding/demo). */
  href?: string;
}) {
  const colors = {
    light: 'bg-zayan text-white hover:bg-zayan-dark focus-visible:outline-zayan',
    dark: 'bg-white text-zayan-night hover:bg-zayan-soft focus-visible:outline-white',
    outline: 'border border-neutral-300 text-zayan-night hover:border-zayan hover:text-zayan focus-visible:outline-zayan',
  }[tone];
  return (
    <a href={href} className={`${BASE} ${colors} ${className}`}>
      {label}
    </a>
  );
}

export function WhatsAppLink({ tone = 'light', className = '' }: { tone?: Tone; className?: string }) {
  const colors =
    tone === 'light'
      ? 'border border-neutral-300 text-zayan-night hover:border-neutral-900 focus-visible:outline-neutral-900'
      : 'border border-white/40 text-white hover:border-white focus-visible:outline-white';
  return (
    <a href={WHATSAPP_URL} target="_blank" rel="noopener noreferrer" className={`${BASE} ${colors} ${className}`}>
      <MessageCircle className="h-4 w-4" aria-hidden />
      Discuter sur WhatsApp
    </a>
  );
}
