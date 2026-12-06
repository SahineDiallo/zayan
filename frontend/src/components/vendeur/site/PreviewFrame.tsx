'use client';
// Cadre de l'aperçu en direct. En mode ordinateur, la page est rendue sur
// 1280 px puis réduite à la largeur disponible, pour voir la vraie mise en
// page ; en mode téléphone, elle fait 390 px.

import { useCallback, useEffect, useRef, useState } from 'react';
import { vendorHref } from '@/src/lib/shopUrl';
import {
  PREVIEW_MESSAGE, READY_MESSAGE, SELECT_MESSAGE, messageOfType, type PreviewMessage, type SelectMessage,
} from '@/src/lib/storefront/messages';
import type { StorefrontDocument } from '@/src/lib/storefront/types';

/** fill : toute la largeur disponible (aperçu plein écran sur téléphone). */
export type Device = 'desktop' | 'mobile' | 'fill';

const DESKTOP_WIDTH = 1280;
const MOBILE_WIDTH = 390;

export default function PreviewFrame({
  document,
  selectedId,
  device,
  onSelect,
}: {
  document: StorefrontDocument;
  selectedId: string | null;
  device: Device;
  onSelect: (sectionId: string) => void;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const latest = useRef<PreviewMessage>({ type: PREVIEW_MESSAGE, document, selectedId });
  const [size, setSize] = useState({ width: 0, height: 0 });

  const post = useCallback(() => {
    frame.current?.contentWindow?.postMessage(latest.current, window.location.origin);
  }, []);

  useEffect(() => {
    latest.current = { type: PREVIEW_MESSAGE, document, selectedId };
    post();
  }, [document, selectedId, post]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.source !== frame.current?.contentWindow) return;
      if (messageOfType(event, READY_MESSAGE)) post();
      const select = messageOfType<SelectMessage>(event, SELECT_MESSAGE);
      if (select) onSelect(select.sectionId);
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [onSelect, post]);

  useEffect(() => {
    const element = box.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      setSize({ width: entry.contentRect.width, height: entry.contentRect.height });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const mobile = device === 'mobile';
  const fill = device === 'fill';
  const scale = mobile || fill ? 1 : Math.min(1, size.width / DESKTOP_WIDTH) || 1;
  const width = fill ? size.width : mobile ? MOBILE_WIDTH : DESKTOP_WIDTH;
  const height = mobile ? size.height - 32 : size.height / scale;

  return (
    <div ref={box} className="relative h-full w-full overflow-hidden">
      {size.width > 0 && (
        <div
          className={mobile ? 'mx-auto mt-4 overflow-hidden rounded-[2rem] border-[6px] border-neutral-900 shadow-xl' : ''}
          style={{ width: mobile ? width + 12 : width * scale, height: mobile ? height : size.height }}
        >
          <iframe
            ref={frame}
            src={vendorHref('/vendeur/boutique/apercu')}
            title="Aperçu de votre site"
            className="block border-0 bg-white"
            style={{
              width,
              height: mobile ? height - 12 : height,
              transform: mobile ? undefined : `scale(${scale})`,
              transformOrigin: 'top left',
            }}
          />
        </div>
      )}
    </div>
  );
}
