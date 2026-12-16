'use client';
// Démo interactive de l'assistant WhatsApp sur l'accueil : le visiteur choisit
// une question et voit la conversation se dérouler (lib/accueil/assistant).
// Les bulles ne s'animent qu'après un clic, jamais au chargement, et restent
// fixes si l'appareil demande moins d'animations (globals.css, .zayan-bubble).

import { useState } from 'react';
import WhatsAppChat from '@/src/components/presentation/WhatsAppChat';
import { ASSISTANT_SCENARIOS } from '@/src/lib/accueil/assistant';

export default function AssistantDemo() {
  const [id, setId] = useState(ASSISTANT_SCENARIOS[0].id);
  const [played, setPlayed] = useState(false);
  const scenario = ASSISTANT_SCENARIOS.find((item) => item.id === id) ?? ASSISTANT_SCENARIOS[0];

  return (
    <div data-demo-assistant className="w-full max-w-[380px]">
      <p className="mb-3 text-center text-sm font-semibold text-white/85 lg:text-left">Essayez : posez une question à l’assistant.</p>
      <div role="group" aria-label="Questions à poser à l’assistant" className="mb-4 flex flex-wrap justify-center gap-2 lg:justify-start">
        {ASSISTANT_SCENARIOS.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={item.id === id}
            onClick={() => {
              setId(item.id);
              setPlayed(true);
            }}
            className="min-h-10 rounded-full border border-white/30 px-3.5 text-sm font-medium text-white/90 transition-colors hover:border-white aria-pressed:border-white aria-pressed:bg-white aria-pressed:text-zayan-night focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white motion-reduce:transition-none"
          >
            {item.label}
          </button>
        ))}
      </div>
      {/* Hauteur réservée à la plus longue conversation : rien ne saute sous la démo. */}
      <div aria-live="polite" className="min-h-[29rem]">
        <WhatsAppChat key={scenario.id} messages={scenario.messages} animated={played} className="max-w-[380px]" />
      </div>
    </div>
  );
}
