'use client';
// « Votre rayon » : le visiteur choisit son type de boutique et voit une fiche
// produit avec ses variantes (prix, stock, code-barres), puis ce que Zayan fait
// pour ce rayon (lib/accueil/rayons). Onglets accessibles au clavier (flèches,
// Début, Fin) ; le fondu ne répond qu'à un geste et s'efface si l'appareil
// demande moins d'animations (globals.css, .sf-fade).

import { useId, useRef, useState, type KeyboardEvent } from 'react';
import { ArrowRight, Check, ScanBarcode } from 'lucide-react';
import { RAYONS, stockState, type StockState } from '@/src/lib/accueil/rayons';
import { featurePath, SECTION_IDS } from '@/src/lib/presentation';
import { formatFcfa } from '@/src/lib/shopSite';

const STOCK_BADGE: Record<StockState, { className: string; label: (stock: number) => string }> = {
  ok: { className: 'bg-emerald-50 text-emerald-800', label: (stock) => `${stock} en stock` },
  bas: { className: 'bg-amber-50 text-amber-800 ring-1 ring-amber-200', label: (stock) => `Stock bas : ${stock}` },
  rupture: { className: 'bg-rose-50 text-rose-800 ring-1 ring-rose-200', label: () => 'Rupture' },
};

export default function Rayons() {
  const baseId = useId();
  const [index, setIndex] = useState(0);
  const [fade, setFade] = useState(false);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const rayon = RAYONS[index];

  const select = (next: number, focus = false) => {
    if (next === index) return;
    setFade(true);
    setIndex(next);
    if (focus) tabs.current[next]?.focus();
  };

  const onKeyDown = (event: KeyboardEvent) => {
    const last = RAYONS.length - 1;
    const moves: Record<string, number> = {
      ArrowRight: index === last ? 0 : index + 1,
      ArrowLeft: index === 0 ? last : index - 1,
      Home: 0,
      End: last,
    };
    if (!(event.key in moves)) return;
    event.preventDefault();
    select(moves[event.key], true);
  };

  return (
    <section id={SECTION_IDS.rayons} className="scroll-mt-16 bg-white px-5 py-20 md:py-28">
      <div className="mx-auto max-w-6xl">
        <div className="max-w-3xl">
          <h2 className="font-display text-balance text-[2.375rem] font-normal leading-[1.05] tracking-[-0.01em] text-zayan-night md:text-[3.5rem]">
            Chaque rayon a ses variantes. Zayan les connaît.
          </h2>
          <p className="mt-5 max-w-2xl text-lg leading-relaxed text-ink-soft">
            Contenances, tailles, couleurs, finitions : chaque variante a son prix, son stock et son code-barres, en boutique comme sur votre site.
          </p>
        </div>

        <div role="tablist" aria-label="Type de boutique" onKeyDown={onKeyDown} className="mt-10 flex flex-wrap gap-2">
          {RAYONS.map((item, i) => (
            <button
              key={item.id}
              ref={(element) => {
                tabs.current[i] = element;
              }}
              id={`${baseId}-onglet-${item.id}`}
              type="button"
              role="tab"
              aria-selected={i === index}
              aria-controls={`${baseId}-panneau`}
              tabIndex={i === index ? 0 : -1}
              onClick={() => select(i)}
              className="min-h-11 rounded-full border border-neutral-300 px-4 text-[15px] font-medium text-ink-soft transition-colors hover:border-zayan aria-selected:border-zayan-night aria-selected:bg-zayan-night aria-selected:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zayan motion-reduce:transition-none"
            >
              {item.label}
            </button>
          ))}
        </div>

        <div
          key={rayon.id}
          id={`${baseId}-panneau`}
          role="tabpanel"
          aria-labelledby={`${baseId}-onglet-${rayon.id}`}
          className={`mt-6 grid items-center gap-10 rounded-[2rem] bg-zayan-soft p-3 sm:p-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:gap-14 lg:p-12 ${fade ? 'sf-fade' : ''}`}
        >
          {/* Fiche produit telle que la montre l'espace vendeur. */}
          <div className="min-w-0 overflow-hidden rounded-2xl bg-white shadow-[0_30px_60px_-35px_rgba(36,6,26,0.45)] ring-1 ring-neutral-200">
            <div className="flex items-center gap-3.5 border-b border-neutral-100 px-5 py-4">
              <span aria-hidden className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-zayan/10 font-display text-2xl text-zayan">
                {rayon.product.charAt(0)}
              </span>
              <div className="min-w-0">
                <p className="truncate text-[17px] font-semibold text-zayan-night">{rayon.product}</p>
                <p className="text-sm text-ink-muted">
                  {rayon.variants.length} variantes, par {rayon.option.toLowerCase()}
                </p>
              </div>
            </div>
            <table className="w-full text-left text-[14px] sm:text-[15px]">
              <caption className="sr-only">Variantes de {rayon.product} : prix, stock et code-barres</caption>
              <thead className="text-[13px] text-ink-muted">
                <tr>
                  <th scope="col" className="pb-2 pl-4 pr-2 pt-4 font-medium sm:pl-5">{rayon.option}</th>
                  <th scope="col" className="px-1.5 pb-2 pt-4 font-medium sm:px-2">Prix</th>
                  <th scope="col" className="px-1.5 pb-2 pt-4 font-medium sm:px-2">Stock</th>
                  <th scope="col" className="pb-2 pl-1 pr-4 pt-4 text-right font-medium sm:pr-5">
                    <span className="sr-only">Code-barres</span>
                    <ScanBarcode aria-hidden className="ml-auto h-4 w-4" />
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100">
                {rayon.variants.map((variant) => {
                  const badge = STOCK_BADGE[stockState(variant.stock)];
                  return (
                    <tr key={variant.name}>
                      <th scope="row" className="py-3.5 pl-4 pr-2 font-medium text-zayan-night sm:pl-5">{variant.name}</th>
                      <td className="whitespace-nowrap px-1.5 py-3.5 text-ink-soft sm:px-2">{formatFcfa(variant.price)}</td>
                      <td className="px-1.5 py-3.5 sm:px-2">
                        <span className={`inline-flex whitespace-nowrap rounded-full px-2 py-0.5 text-[12px] font-medium sm:px-2.5 sm:text-[13px] ${badge.className}`}>
                          {badge.label(variant.stock)}
                        </span>
                      </td>
                      <td className="py-3.5 pl-1 pr-4 text-right text-zayan sm:pr-5">
                        <Check aria-label="Code-barres enregistré" className="ml-auto h-4 w-4" />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div>
            <h3 className="font-display text-[1.75rem] font-normal leading-[1.1] text-zayan-night">{rayon.label}</h3>
            <ul className="mt-5 space-y-4">
              {rayon.points.map((point) => (
                <li key={point} className="flex items-start gap-3 text-[16px] leading-relaxed text-ink-soft">
                  <Check aria-hidden className="mt-1 h-4 w-4 shrink-0 text-zayan" />
                  {point}
                </li>
              ))}
            </ul>
            <a
              href={featurePath('stock')}
              className="mt-7 inline-flex items-center gap-1.5 rounded-sm text-[15px] font-semibold text-zayan hover:text-zayan-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zayan"
            >
              Voir le module Stock
              <ArrowRight aria-hidden className="h-4 w-4" />
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
