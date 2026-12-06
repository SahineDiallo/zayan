'use client';
// Brouillon de l'accueil dans l'éditeur « Mon site » (spec §6).
// Chaque changement s'enregistre 1 s après le dernier ; une seule requête
// part à la fois et la suivante reprend la version renvoyée par la
// précédente. Un 409 veut dire que le brouillon a changé ailleurs (autre
// onglet, autre personne) : l'éditeur s'arrête et propose de recharger.

import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError, apiClient } from '@/src/lib/apiClient';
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
  const version = useRef(0);
  const pending = useRef<StorefrontDocument | null>(null);
  const request = useRef<Promise<void> | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const conflict = useRef(false);

  const accept = useCallback((data: DraftState & { document?: StorefrontDocument }) => {
    version.current = data.version;
    setState({ published_at: data.published_at, unpublished_changes: data.unpublished_changes, advice: data.advice });
    if (data.document) {
      current.current = data.document;
      setDocumentState(data.document);
    }
  }, []);

  const fail = useCallback((error: unknown) => {
    if (error instanceof ApiError && error.status === 409) {
      conflict.current = true;
      pending.current = null;
      setStatus('conflict');
      return;
    }
    const fields = invalidErrors(error);
    if (fields) setErrors(fields);
    // 403 (offre) : apiClient a déjà ouvert le message de l'offre.
    setStatus('error');
  }, []);

  /** Envoie le dernier état en attente, puis le suivant s'il en est arrivé un pendant l'envoi. */
  const flush = useCallback(async (): Promise<void> => {
    if (request.current) return request.current;
    const next = pending.current;
    if (!next || !vendorId || conflict.current) return;
    pending.current = null;
    request.current = (async () => {
      try {
        const data = await apiClient.put<DraftState>('/storefront/draft/', {
          vendor: vendorId,
          version: version.current,
          document: next,
        });
        accept(data);
        setErrors({});
        if (!pending.current) setStatus('saved');
      } catch (error) {
        fail(error);
      } finally {
        request.current = null;
      }
    })();
    await request.current;
    if (pending.current && !conflict.current) await flush();
  }, [vendorId, accept, fail]);

  /** Attend que tout soit enregistré (avant de publier ou d'annuler). */
  const settle = useCallback(async () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    while ((pending.current || request.current) && !conflict.current) {
      await (request.current ?? flush());
    }
  }, [flush]);

  const load = useCallback(async () => {
    if (!vendorId) return;
    setStatus('loading');
    conflict.current = false;
    pending.current = null;
    try {
      const data = await apiClient.get<DraftState & { document: StorefrontDocument }>(
        `/storefront/draft/?vendor=${encodeURIComponent(vendorId)}`,
      );
      accept(data);
      setErrors({});
      setStatus('saved');
    } catch (error) {
      fail(error);
    }
  }, [vendorId, accept, fail]);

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
      if (!current.current || conflict.current) return;
      const next = updater(current.current);
      current.current = next;
      setDocumentState(next);
      pending.current = next;
      setStatus('saving');
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        timer.current = null;
        flush();
      }, SAVE_DELAY);
    },
    [flush],
  );

  /** Publie le brouillon enregistré ; renvoie true si le site est à jour. */
  const publish = useCallback(async (): Promise<boolean> => {
    await settle();
    if (conflict.current || !vendorId) return false;
    try {
      const data = await apiClient.post<{ published_at: string }>('/storefront/publish/', {
        vendor: vendorId,
        version: version.current,
      });
      setState((previous) => ({ ...previous, published_at: data.published_at, unpublished_changes: 0 }));
      setErrors({});
      setStatus('saved');
      return true;
    } catch (error) {
      fail(error);
      return false;
    }
  }, [settle, vendorId, fail]);

  /** Revient à la version publiée (ou à l'accueil de départ). */
  const discard = useCallback(async () => {
    await settle();
    if (!vendorId) return;
    pending.current = null;
    try {
      accept(await apiClient.post<DraftState & { document: StorefrontDocument }>('/storefront/discard/', { vendor: vendorId }));
      conflict.current = false;
      setErrors({});
      setStatus('saved');
    } catch (error) {
      fail(error);
    }
  }, [settle, vendorId, accept, fail]);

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
    reload: load,
  };
}
