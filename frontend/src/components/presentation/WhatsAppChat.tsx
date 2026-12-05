// Conversation WhatsApp avec l'assistant de Zayan, dessinée en HTML. Les
// bulles apparaissent l'une après l'autre (CSS, classe zayan-bubble de
// globals.css), sauf si le système demande moins d'animations.

import { Check, Mic, Play } from 'lucide-react';

export type ChatMessage = {
  from: 'merchant' | 'assistant';
  text?: string;
  /** Message vocal : sa durée en secondes. */
  voice?: { seconds: number };
};

/** Hauteurs (en %) des barres de l'onde d'un message vocal. */
const WAVE = [30, 55, 80, 45, 95, 60, 35, 75, 50, 90, 40, 65, 85, 30, 55, 70, 45, 25];

function VoiceNote({ seconds }: { seconds: number }) {
  return (
    <span className="flex items-center gap-2.5">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#00a884] text-white">
        <Play className="ml-0.5 h-4 w-4 fill-current" aria-hidden />
      </span>
      <span className="flex h-6 items-center gap-[2px]" aria-hidden>
        {WAVE.map((h, i) => (
          <span key={i} className="w-[3px] rounded-full bg-neutral-500/70" style={{ height: `${h}%` }} />
        ))}
      </span>
      <span className="text-xs text-neutral-500">0:{String(seconds).padStart(2, '0')}</span>
      <span className="sr-only">Message vocal de {seconds} secondes</span>
    </span>
  );
}

export default function WhatsAppChat({ messages, animated = true, className = '' }: { messages: ChatMessage[]; animated?: boolean; className?: string }) {
  return (
    <figure
      className={`w-full max-w-[340px] overflow-hidden rounded-[22px] border border-black/5 bg-[#efe7de] shadow-[0_24px_60px_-20px_rgba(36,6,26,0.45)] ${className}`}
      aria-label="Exemple de conversation avec l'assistant WhatsApp de Zayan"
    >
      <figcaption className="flex items-center gap-3 bg-[#075e54] px-4 py-3 text-white">
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-zayan text-sm font-extrabold">Z</span>
        <span className="flex flex-col leading-tight">
          <span className="text-[15px] font-semibold">Assistant Zayan</span>
          <span className="text-xs text-white/75">en ligne</span>
        </span>
      </figcaption>
      <ol className="flex flex-col gap-2 p-3">
        {messages.map((message, i) => {
          const mine = message.from === 'merchant';
          return (
            <li
              key={i}
              data-chat-bubble
              className={`${animated ? 'zayan-bubble' : ''} relative max-w-[85%] rounded-xl px-3 py-2 text-[14px] leading-snug text-neutral-900 shadow-[0_1px_0.5px_rgba(0,0,0,0.13)] ${
                mine ? 'self-end rounded-tr-sm bg-[#d9fdd3]' : 'self-start rounded-tl-sm bg-white'
              }`}
              style={animated ? { animationDelay: `${0.3 + i * 0.7}s` } : undefined}
            >
              <span className="sr-only">{mine ? 'La gérante : ' : 'L\'assistant : '}</span>
              {message.voice ? <VoiceNote seconds={message.voice.seconds} /> : message.text}
              {mine && (
                <span className="ml-2 inline-flex translate-y-0.5 text-[#53bdeb]" aria-hidden>
                  <Check className="-mr-2.5 h-3.5 w-3.5" />
                  <Check className="h-3.5 w-3.5" />
                </span>
              )}
            </li>
          );
        })}
      </ol>
      <div className="flex items-center gap-2 px-3 pb-3" aria-hidden>
        <span className="h-10 flex-1 rounded-full bg-white" />
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#00a884] text-white">
          <Mic className="h-5 w-5" />
        </span>
      </div>
    </figure>
  );
}
