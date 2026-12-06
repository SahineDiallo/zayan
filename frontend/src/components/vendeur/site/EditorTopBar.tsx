'use client';
// Barre du haut de l'éditeur : état du brouillon, largeur de l'aperçu,
// « Annuler les changements » et « Publier ».

import { ExternalLink, Monitor, Smartphone } from 'lucide-react';
import { useState } from 'react';
import type { DraftStatus } from '@/src/hooks/useStorefrontDraft';
import ConfirmDialog from './ConfirmDialog';
import type { Device } from './PreviewFrame';

function statusText(status: DraftStatus, unpublished: number, incomplete: boolean): string {
  if (status === 'loading') return 'Chargement…';
  if (status === 'saving') return 'Enregistrement…';
  if (status === 'conflict') return 'Modifié ailleurs';
  if (status === 'error') return incomplete ? 'À compléter' : 'Non enregistré';
  if (unpublished === 0) return 'Enregistré, site à jour';
  return `Enregistré, ${unpublished} ${unpublished > 1 ? 'changements' : 'changement'} à publier`;
}

const DOT: Record<DraftStatus, string> = {
  loading: 'bg-cockpit-outline',
  saving: 'bg-cockpit-warning animate-pulse motion-reduce:animate-none',
  saved: 'bg-cockpit-success',
  error: 'bg-cockpit-error',
  conflict: 'bg-cockpit-error',
};

export default function EditorTopBar({
  status,
  unpublished,
  incomplete,
  device,
  onDevice,
  publishing,
  siteUrl,
  onPublish,
  onDiscard,
}: {
  status: DraftStatus;
  unpublished: number;
  incomplete: boolean;
  device: Device;
  onDevice: (device: Device) => void;
  publishing: boolean;
  siteUrl: string | null;
  onPublish: () => void;
  onDiscard: () => void;
}) {
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const canPublish = !publishing && (status === 'saving' || status === 'saved') && (unpublished > 0 || status === 'saving');
  const canDiscard = status !== 'loading' && status !== 'conflict' && (unpublished > 0 || status === 'error');
  const deviceButton = (value: Device, label: string, Icon: typeof Monitor) => (
    <button
      type="button"
      aria-pressed={device === value}
      onClick={() => onDevice(value)}
      className={`inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-semibold transition-colors ${
        device === value ? 'bg-cockpit-surface-lowest text-cockpit-on-surface shadow-sm' : 'text-cockpit-on-surface-variant hover:text-cockpit-on-surface'
      }`}
    >
      <Icon className="h-3.5 w-3.5" aria-hidden />
      {label}
    </button>
  );

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-cockpit-outline-variant/30 bg-cockpit-surface-lowest px-4 py-3">
      <div className="min-w-0 basis-full sm:basis-0 sm:flex-1">
        <h1 className="font-cockpit-display text-lg font-bold leading-tight text-cockpit-on-surface">Mon site</h1>
        <p className="flex items-center gap-1.5 text-xs text-cockpit-on-surface-variant" role="status">
          <span className={`inline-block h-2 w-2 shrink-0 rounded-full ${DOT[status]}`} aria-hidden />
          {statusText(status, unpublished, incomplete)}
        </p>
      </div>
      <div className="hidden items-center rounded-lg bg-cockpit-surface-low p-1 lg:flex">
        {deviceButton('desktop', 'Ordinateur', Monitor)}
        {deviceButton('mobile', 'Téléphone', Smartphone)}
      </div>
      <div className="ml-auto flex items-center gap-2">
        {siteUrl && (
          <a
            href={siteUrl}
            target="_blank"
            rel="noopener"
            className="hidden h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold text-cockpit-on-surface-variant hover:text-cockpit-on-surface sm:inline-flex"
          >
            Voir mon site
            <ExternalLink className="h-3.5 w-3.5" aria-hidden />
          </a>
        )}
        {canDiscard && (
          <button
            type="button"
            onClick={() => setConfirmDiscard(true)}
            className="h-9 rounded-lg px-3 text-sm font-semibold text-cockpit-on-surface-variant hover:bg-cockpit-surface-low hover:text-cockpit-on-surface"
          >
            Annuler les changements
          </button>
        )}
        <button
          type="button"
          disabled={!canPublish}
          onClick={onPublish}
          className="h-9 rounded-lg bg-cockpit-primary-container px-4 text-sm font-semibold text-cockpit-on-primary transition-colors hover:bg-cockpit-primary disabled:cursor-not-allowed disabled:opacity-45"
        >
          {publishing ? 'Publication…' : 'Publier'}
        </button>
      </div>
      <ConfirmDialog
        open={confirmDiscard}
        title="Annuler les changements ?"
        description="Votre brouillon revient à la version publiée de votre site. Les changements non publiés seront perdus."
        confirmLabel="Annuler les changements"
        cancelLabel="Garder mes changements"
        onConfirm={onDiscard}
        onClose={() => setConfirmDiscard(false)}
      />
    </div>
  );
}
