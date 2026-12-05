// Maquette de l'espace de gestion d'une boutique, dessinée en HTML. Chiffres
// d'exemple, cohérents avec la conversation du haut de page.

import { AlertTriangle, BarChart3, Boxes, LayoutDashboard, ShoppingBag, Store, Users, Wallet } from 'lucide-react';

const MENU = [
  { icon: LayoutDashboard, label: 'Aperçu', active: true },
  { icon: Wallet, label: 'Caisse' },
  { icon: ShoppingBag, label: 'Commandes' },
  { icon: Boxes, label: 'Inventaire' },
  { icon: Users, label: 'Clients' },
  { icon: BarChart3, label: 'Ventes' },
  { icon: Store, label: 'Ma boutique' },
];

const KPIS = [
  { label: 'Chiffre du jour', value: '186 500', unit: 'FCFA' },
  { label: 'Ventes du jour', value: '14', unit: '' },
  { label: 'Stock bas', value: '3', unit: 'produits', alert: true },
];

const SALES = [
  { name: 'Sérum éclat vitamine C', who: 'Caisse · 10:42', amount: '15 000' },
  { name: 'Beurre de karité 250 g', who: 'En ligne · Wave', amount: '6 500' },
  { name: 'Coffret soin du soir', who: 'En ligne · à la livraison', amount: '22 000' },
];

export default function DashboardMock() {
  return (
    <div className="overflow-hidden rounded-2xl border border-neutral-200 bg-white text-left shadow-[0_40px_90px_-40px_rgba(36,6,26,0.35)]" aria-hidden>
      <div className="flex items-center gap-2 border-b border-neutral-200 bg-neutral-50 px-4 py-2.5">
        <span className="h-2.5 w-2.5 rounded-full bg-neutral-300" />
        <span className="h-2.5 w-2.5 rounded-full bg-neutral-300" />
        <span className="h-2.5 w-2.5 rounded-full bg-neutral-300" />
        <span className="ml-3 rounded-md bg-white px-3 py-0.5 text-xs text-neutral-500 ring-1 ring-neutral-200">app.zayan-sn.com</span>
      </div>
      <div className="flex">
        <aside className="hidden w-48 shrink-0 bg-zayan-night px-3 py-4 sm:block">
          <p className="px-2 text-sm font-extrabold tracking-[0.18em] text-white">ZAYAN</p>
          <ul className="mt-5 space-y-1">
            {MENU.map(({ icon: Icon, label, active }) => (
              <li key={label} className={`flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-[13px] ${active ? 'bg-white/12 text-white' : 'text-white/60'}`}>
                <Icon className="h-4 w-4" />
                {label}
              </li>
            ))}
          </ul>
        </aside>
        <div className="min-w-0 flex-1 bg-zayan-soft p-4 sm:p-6">
          <p className="text-[13px] text-neutral-500">Bonjour Awa</p>
          <p className="text-lg font-bold text-neutral-950">Aperçu de la journée</p>
          <div className="mt-4 grid grid-cols-3 gap-2 sm:gap-3">
            {KPIS.map((kpi) => (
              <div key={kpi.label} className="rounded-xl bg-white p-2.5 ring-1 ring-neutral-200 sm:p-3.5">
                <p className="flex items-center gap-1 text-[11px] text-neutral-500 sm:text-xs">
                  {kpi.alert && <AlertTriangle className="h-3 w-3 text-amber-500" />}
                  {kpi.label}
                </p>
                <p className="mt-1 text-base font-bold tabular-nums text-neutral-950 sm:text-2xl">
                  {kpi.value} <span className="text-[10px] font-medium text-neutral-500 sm:text-xs">{kpi.unit}</span>
                </p>
              </div>
            ))}
          </div>
          <div className="mt-3 grid gap-3 md:grid-cols-[1.5fr_1fr]">
            <div className="rounded-xl bg-white p-3.5 ring-1 ring-neutral-200">
              <p className="text-xs font-semibold text-neutral-700">Ventes de la semaine</p>
              <svg viewBox="0 0 300 90" className="mt-2 h-24 w-full" preserveAspectRatio="none">
                <defs>
                  <linearGradient id="zayan-area" x1="0" x2="0" y1="0" y2="1">
                    <stop offset="0" stopColor="#9B0762" stopOpacity="0.28" />
                    <stop offset="1" stopColor="#9B0762" stopOpacity="0" />
                  </linearGradient>
                </defs>
                <path d="M0 70 C30 62 45 48 75 52 S120 30 150 36 S200 18 225 26 S270 8 300 12 L300 90 L0 90 Z" fill="url(#zayan-area)" />
                <path d="M0 70 C30 62 45 48 75 52 S120 30 150 36 S200 18 225 26 S270 8 300 12" fill="none" stroke="#9B0762" strokeWidth="2.5" />
              </svg>
            </div>
            <div className="hidden rounded-xl bg-white p-3.5 ring-1 ring-neutral-200 md:block">
              <p className="text-xs font-semibold text-neutral-700">Dernières ventes</p>
              <ul className="mt-2 space-y-2.5">
                {SALES.map((sale) => (
                  <li key={sale.name} className="flex items-start justify-between gap-2">
                    <span className="min-w-0">
                      <span className="block truncate text-[12px] font-medium text-neutral-900">{sale.name}</span>
                      <span className="block text-[11px] text-neutral-500">{sale.who}</span>
                    </span>
                    <span className="shrink-0 text-[12px] font-semibold text-neutral-900">{sale.amount}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
