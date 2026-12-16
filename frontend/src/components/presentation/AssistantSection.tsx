// L'assistant WhatsApp : ce qu'il sait faire, et la garantie qu'il ne
// change rien sans l'accord de la gérante (il demande toujours confirmation
// avant d'écrire, voir catalog/services/assistant.py).

import { BellRing, MessageSquareText, PackagePlus, Receipt, ShieldCheck } from 'lucide-react';
import WhatsAppChat, { type ChatMessage } from '@/src/components/presentation/WhatsAppChat';
import { NIGHT_DOTS, VITRINE } from '@/src/components/presentation/vitrine';
import { SECTION_IDS } from '@/src/lib/presentation';

/** La conversation d'exemple, reprise sur la page du module (app/presentation/fonctionnalites). */
export const ASSISTANT_CHAT: ChatMessage[] = [
  { from: 'merchant', voice: { seconds: 9 } },
  { from: 'assistant', text: 'Il vous reste 4 Beurre de karité 250 g et 2 Huile de baobab 100 ml.' },
  { from: 'merchant', text: 'Ajoute le savon noir à 2 500, 20 pièces' },
  { from: 'assistant', text: 'Je crée « Savon noir », 2 500 FCFA, 20 en stock ? Répondez oui ou non.' },
  { from: 'merchant', text: 'oui' },
  { from: 'assistant', text: 'C’est fait : Savon noir est en vente.' },
];

const CAPABILITIES = [
  { icon: MessageSquareText, text: 'Demandez votre stock, vos ventes du jour ou les commandes à livrer.' },
  { icon: Receipt, text: 'Enregistrez une vente en une phrase.' },
  { icon: PackagePlus, text: "Ajoutez un produit sans ouvrir l’application." },
];

export default function AssistantSection() {
  return (
    <section
      id={SECTION_IDS.assistant}
      className={`scroll-mt-16 overflow-hidden px-5 py-20 md:py-28 ${VITRINE} ${NIGHT_DOTS}`}
    >
      <div className="mx-auto grid max-w-6xl items-center gap-14 lg:grid-cols-[1.1fr_1fr]">
        <div>
          <h2 className="font-display text-balance text-[2.375rem] font-normal tracking-[-0.01em] md:text-[3.5rem] leading-[1.05]">Gérez votre boutique depuis WhatsApp.</h2>
          <p className="mt-5 max-w-xl text-lg leading-relaxed text-white/80">
            Écrivez ou envoyez un vocal, en français ou en wolof, depuis votre téléphone. L’assistant vous répond en français.
          </p>

          <ul className="mt-8 space-y-4">
            {CAPABILITIES.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-start gap-3.5 text-[16px] text-white/90">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/10">
                  <Icon className="h-[18px] w-[18px]" aria-hidden />
                </span>
                <span className="pt-1.5">{text}</span>
              </li>
            ))}
          </ul>

          <div className="mt-9 flex items-start gap-3.5 rounded-2xl bg-white/10 p-5 ring-1 ring-white/15">
            <ShieldCheck className="mt-0.5 h-6 w-6 shrink-0 text-white" aria-hidden />
            <div>
              <p className="font-bold">Rien n’est enregistré sans votre oui.</p>
              <p className="mt-1 text-[15px] text-white/75">L’assistant vous montre ce qu’il va faire et attend votre confirmation.</p>
            </div>
          </div>
          <p className="mt-5 flex items-center gap-2 text-[15px] text-white/80">
            <BellRing className="h-4 w-4 shrink-0" aria-hidden />
            Vous recevez aussi une alerte sur WhatsApp quand un produit passe en stock bas.
          </p>
        </div>

        <div className="flex justify-center lg:justify-end">
          <WhatsAppChat messages={ASSISTANT_CHAT} animated={false} className="max-w-[380px]" />
        </div>
      </div>
    </section>
  );
}
