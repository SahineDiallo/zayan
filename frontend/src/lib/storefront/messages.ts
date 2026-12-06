// Messages entre l'éditeur « Mon site » et son aperçu (iframe de même
// origine). Chaque côté ignore ce qui ne vient pas de sa propre origine.

import type { StorefrontDocument } from './types';

/** Éditeur → aperçu : le brouillon à afficher et la section choisie. */
export const PREVIEW_MESSAGE = 'zayan:storefront-preview';
/** Aperçu → éditeur : la marchande a cliqué sur une section. */
export const SELECT_MESSAGE = 'zayan:storefront-select';
/** Aperçu → éditeur : l'aperçu est prêt à recevoir le brouillon. */
export const READY_MESSAGE = 'zayan:storefront-ready';

export type PreviewMessage = { type: typeof PREVIEW_MESSAGE; document: StorefrontDocument; selectedId: string | null };
export type SelectMessage = { type: typeof SELECT_MESSAGE; sectionId: string };
export type ReadyMessage = { type: typeof READY_MESSAGE };

/** Le message vient-il de cette origine et porte-t-il le type attendu ? */
export function messageOfType<T extends { type: string }>(event: MessageEvent, type: T['type']): T | null {
  if (event.origin !== window.location.origin) return null;
  const data = event.data as { type?: unknown } | null;
  return data && typeof data === 'object' && data.type === type ? (data as T) : null;
}
