'use client';

import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { apiClient } from '@/src/lib/apiClient';
import { extractErrorMessage } from '@/src/lib/errors';
import { displayPhone, whatsappUrl } from '@/src/lib/phone';

interface LinkStatus {
  linked: boolean;
  code: string | null;
  expires_at: string | null;
  assistant_number: string;
}

interface WhatsAppLinkCardProps {
  vendorId: string;
  /** Numéro de la boutique : l'assistant y envoie ses réponses. */
  shopNumber: string;
}

// WhatsApp cache parfois le numéro de l'expéditeur (identifiant masqué) :
// l'assistant ne reconnaît alors pas la boutique et ne répond pas. Le
// propriétaire relie son WhatsApp en envoyant un code depuis son téléphone.
const WhatsAppLinkCard = ({ vendorId, shopNumber }: WhatsAppLinkCardProps) => {
  const [status, setStatus] = useState<LinkStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const url = `/vendors/whatsapp-liaison/?vendor=${vendorId}`;

  // Sans accès (pas propriétaire), la requête échoue et la carte reste cachée.
  const load = useCallback(() => apiClient.get<LinkStatus>(url).then(setStatus, () => undefined), [url]);

  useEffect(() => {
    load();
  }, [load]);

  // Tant qu'un code attend, on regarde toutes les 5 secondes si le message
  // est arrivé : la page passe d'elle-même à « relié ».
  const waiting = Boolean(status?.code);
  useEffect(() => {
    if (!waiting) return;
    const id = window.setInterval(load, 5000);
    return () => window.clearInterval(id);
  }, [waiting, load]);

  const run = async (action: () => Promise<unknown>, fallback: string) => {
    setBusy(true);
    setError(null);
    try {
      await action();
      await load();
    } catch (err) {
      setError(extractErrorMessage(err, fallback));
    } finally {
      setBusy(false);
    }
  };

  if (!status) return null;

  const message = status.code ? `ZAYAN ${status.code}` : '';
  const assistant = status.assistant_number;
  const openWhatsapp = status.code ? whatsappUrl(assistant, message) : null;

  return (
    <div className="border border-cockpit-outline-variant/40 rounded-xl p-5">
      <h2 className="font-cockpit-display text-lg font-bold text-cockpit-on-surface mb-1">Assistant WhatsApp</h2>
      <p className="text-sm text-cockpit-on-surface-variant mb-4">
        L’assistant répond aux messages et aux vocaux envoyés depuis le WhatsApp de la boutique. S’il ne vous répond pas,
        WhatsApp cache sans doute votre numéro : reliez votre WhatsApp avec un code.
      </p>

      {status.linked && (
        <p className="flex items-center gap-2 text-sm text-cockpit-on-surface mb-4">
          <CheckCircle2 className="w-4 h-4 text-cockpit-primary shrink-0" aria-hidden="true" />
          Un WhatsApp est relié à l’assistant.
        </p>
      )}

      {status.code && (
        <div className="rounded-xl bg-cockpit-surface-container p-4 mb-4">
          <p className="text-sm text-cockpit-on-surface mb-2">
            Depuis le WhatsApp du {displayPhone(shopNumber)}, envoyez ce message{' '}
            {assistant ? `au ${displayPhone(assistant)}` : 'au numéro de l’assistant Zayan, celui qui vous envoie les notifications'}{'\u00a0'}:
          </p>
          <p className="font-cockpit-display text-2xl font-bold tracking-widest text-cockpit-on-surface select-all">{message}</p>
          <p className="text-xs text-cockpit-on-surface-variant mt-2">
            Code valable 15 minutes, utilisable une fois. Cette page se met à jour dès que le message arrive.
          </p>
          {openWhatsapp && (
            <a
              href={openWhatsapp}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-block mt-3 text-sm font-semibold text-cockpit-primary underline underline-offset-2"
            >
              Ouvrir WhatsApp avec ce message
            </a>
          )}
        </div>
      )}

      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          disabled={busy}
          onClick={() => run(() => apiClient.post(url), 'Impossible de créer le code.')}
          className="bg-cockpit-primary-container hover:bg-cockpit-primary transition-colors text-white text-sm font-semibold px-5 py-2.5 rounded-xl disabled:opacity-60"
        >
          {status.code ? 'Nouveau code' : status.linked ? 'Relier un autre WhatsApp' : 'Relier mon WhatsApp'}
        </button>
        {status.linked && (
          <button
            type="button"
            disabled={busy}
            onClick={() => run(() => apiClient.delete(url), 'Impossible de délier ce WhatsApp.')}
            className="border border-cockpit-outline-variant text-cockpit-on-surface text-sm font-semibold px-5 py-2.5 rounded-xl hover:bg-cockpit-surface-container disabled:opacity-60"
          >
            Délier
          </button>
        )}
      </div>
      {error && <p className="mt-3 text-sm text-cockpit-error">{error}</p>}
    </div>
  );
};

export default WhatsAppLinkCard;
