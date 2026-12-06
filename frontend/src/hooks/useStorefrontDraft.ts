'use client';
// Brouillon de l'accueil dans l'éditeur « Mon site » (spec §6).
// Chaque changement s'enregistre 1 s après le dernier ; une seule requête
// part à la fois et la suivante reprend la version renvoyée par la
// précédente. Un 409 veut dire que le brouillon a changé ailleurs (autre
// onglet, autre personne) : l'éditeur s'arrête et propose de recharger.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ApiError, apiClient } from '@/src/lib/apiClient';
import { DraftQueue } from '@/src/lib/storefront/draftQueue';
import type { StorefrontDocument } from '@/src/lib/storefront/types';

export type DraftStatus = 'loading' | 'saving' | 'saved' | 'error' | 'conflict';
export type Advice = { section_id: string | null; message: string };

type DraftState = {
  version: number;
  published_at: string | null;
  unpublished_changes: number;
  advice: Advice[];
};

const SAVE_DELAY = 1000;

function invalidErrors(error: unknown): Record<string, string> | null {
  if (!(error instanceof ApiError) || error.status !== 400) return null;
  const body = error.body as { code?: string; errors?: Record<string, string> } | null;
  return body?.code === 'invalid_document' && body.errors ? body.errors : null;
}

export function useStorefrontDraft(vendorId: string | undefined) {
  const [document, setDocumentState] = useState<StorefrontDocument | null>(null);
  const [status, setStatus] = useState<DraftStatus>('loading');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [state, setState] = useState<Omit<DraftState, 'version'>>({ published_at: null, unpublished_changes: 0, advice: [] });

  const current = useRef<StorefrontDocument | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const show = useCallback((data: DraftState & { document?: StorefrontDocument }) => {
    setState({ published_at: data.published_at, unpublished_changes: data.unpublished_changes, advice: data.advice });
    if (data.document) {
      current.current = data.document;
      setDocumentState(data.document);
    }
  }, []);

  /** Affiche l'échec ; renvoie true si c'est un conflit (409). */
  const fail = useCallback((error: unknown): boolean => {
    if (error instanceof ApiError && error.status === 409) {
      setStatus('conflict');
      return true;
    }
    const fields = invalidErrors(error);
    if (fields) setErrors(fields);
    // 403 (offre) : apiClient a déjà ouvert le message de l'offre.
    setStatus('error');
    return false;
  }, []);

  // Une file par boutique : la changer repart d'un brouillon chargé.
  const queue = useMemo(
    () =>
      new DraftQueue<StorefrontDocument, DraftState>({
        save: (document, version) =>
          apiClient.put<DraftState>('/storefront/draft/', { vendor: vendorId, version, document }),
        saved: (data, idle) => {
          // La réponse d'un enregistrement ne renvoie pas le document : seul l'état change.
          setState({ published_at: data.published_at, unpublished_changes: data.unpublished_changes, advice: data.advice });
          setErrors({});
          if (idle) setStatus('saved');
        },
        failed: fail,
      }),
    [vendorId, fail],
  );

  /** Attend que tout soit envoyé (avant de publier ou d'annuler) ; true si le serveur a le dernier état. */
  const settle = useCallback(async () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    return queue.settle();
  }, [queue]);

  const load = useCallback(async () => {
    if (!vendorId) return;
    queue.reset();
    // Les mises à jour d'état arrivent dans les rappels de la requête, jamais pendant l'effet qui charge.
    const url = `/storefront/draft/?vendor=${encodeURIComponent(vendorId)}`;
    await apiClient.get<DraftState & { document: StorefrontDocument }>(url).then(
      (data) => {
        queue.loaded(data.version);
        show(data);
        setErrors({});
        setStatus('saved');
      },
      (error: unknown) => {
        if (fail(error)) queue.stop();
      },
    );
  }, [vendorId, queue, show, fail]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  // Changements pas encore enregistrés : le navigateur demande confirmation avant de quitter.
  useEffect(() => {
    if (status !== 'saving') return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [status]);

  const setDocument = useCallback(
    (updater: (document: StorefrontDocument) => StorefrontDocument) => {
      if (!current.current || queue.conflict) return;
      const next = updater(current.current);
      current.current = next;
      setDocumentState(next);
      queue.push(next);
      setStatus('saving');
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        timer.current = null;
        queue.flush();
      }, SAVE_DELAY);
    },
    [queue],
  );

  /** Recharge le brouillon du serveur (après un conflit). */
  const reload = useCallback(() => {
    setStatus('loading');
    return load();
  }, [load]);

  /** Publie le brouillon enregistré ; renvoie true si le site est à jour. */
  const publish = useCallback(async (): Promise<boolean> => {
    if (!(await settle()) || !vendorId) return false;
    try {
      const data = await apiClient.post<{ published_at: string }>('/storefront/publish/', {
        vendor: vendorId,
        version: queue.version,
      });
      setState((previous) => ({ ...previous, published_at: data.published_at, unpublished_changes: 0 }));
      setErrors({});
      setStatus('saved');
      return true;
    } catch (error) {
      if (fail(error)) queue.stop();
      return false;
    }
  }, [settle, vendorId, queue, fail]);

  /** Revient à la version publiée (ou à l'accueil de départ). */
  const discard = useCallback(async () => {
    await settle();
    if (!vendorId) return;
    queue.cancel();
    try {
      const data = await apiClient.post<DraftState & { document: StorefrontDocument }>('/storefront/discard/', {
        vendor: vendorId,
      });
      queue.reset();
      queue.loaded(data.version);
      show(data);
      setErrors({});
      setStatus('saved');
    } catch (error) {
      if (fail(error)) queue.stop();
    }
  }, [settle, vendorId, queue, show, fail]);

  return {
    document,
    setDocument,
    status,
    errors,
    advice: state.advice,
    unpublishedChanges: state.unpublished_changes,
    publishedAt: state.published_at,
    publish,
    discard,
    reload,
  };
}
