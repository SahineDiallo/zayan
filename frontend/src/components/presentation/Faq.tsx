// Questions fréquentes, en <details> (sans JavaScript). Chaque réponse suit
// le fonctionnement réel : vendors/plans.py (essai, commission),
// check_subscriptions.py et vendors/access.py (renouvellement),
// test_subscription_upgrade.py (changement d'abonnement),
// catalog/whatsapp_views.py (numéro reconnu par l'assistant).

import { Plus } from 'lucide-react';
import { SECTION_IDS } from '@/src/lib/presentation';

const QUESTIONS = [
  {
    q: "Comment marche l'essai de 7 jours ?",
    a: "Les abonnements mensuels commencent par 7 jours d'essai : vous découvrez Zayan avec votre propre boutique avant de payer.",
  },
  {
    q: 'Comment je paie mon abonnement ?',
    a: "Avec Wave. Il n'y a pas de prélèvement automatique : vous renouvelez depuis votre espace, et un rappel vous prévient avant l'échéance.",
  },
  {
    q: 'Que se passe-t-il si je ne renouvelle pas ?',
    a: "Après un délai de grâce, votre boutique est masquée aux clientes et votre espace est mis en pause. Vos produits et vos données sont gardés : tout revient dès le paiement.",
  },
  {
    q: 'Que veut dire la commission de 6 % de Jànq-bi ?',
    a: "Jànq-bi se paie une seule fois. En échange, Zayan prélève 6 % de chaque vente enregistrée. Les abonnements mensuels n'ont pas de commission.",
  },
  {
    q: "Puis-je changer d'abonnement ?",
    a: "Oui, vers un abonnement supérieur (de Lingeer à Dalincor, de Dalincor à Wurus). Vous le demandez depuis votre espace ; il s'applique à votre prochain renouvellement.",
  },
  {
    q: "Comment marche l'assistant WhatsApp ?",
    a: "Écrivez-lui ou envoyez un vocal, en français ou en wolof, depuis le numéro WhatsApp enregistré pour votre boutique. Il vous répond en français, et vous demande toujours confirmation avant d'enregistrer quoi que ce soit.",
  },
];

export default function Faq() {
  return (
    <section id={SECTION_IDS.faq} className="scroll-mt-16 px-5 py-20 md:py-28">
      <div className="mx-auto max-w-3xl">
        <h2 className="text-balance text-center text-3xl font-extrabold tracking-tight text-neutral-950 md:text-5xl">Questions fréquentes</h2>
        <div className="mt-12 divide-y divide-neutral-200 border-y border-neutral-200">
          {QUESTIONS.map(({ q, a }) => (
            <details key={q} className="group py-1">
              <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 rounded-md py-3 text-left text-[17px] font-semibold text-neutral-950 focus-visible:outline-2 focus-visible:outline-zayan [&::-webkit-details-marker]:hidden">
                {q}
                <Plus className="h-5 w-5 shrink-0 text-zayan transition-transform group-open:rotate-45 motion-reduce:transition-none" aria-hidden />
              </summary>
              <p className="pb-5 pr-9 text-[16px] leading-relaxed text-neutral-600">{a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
