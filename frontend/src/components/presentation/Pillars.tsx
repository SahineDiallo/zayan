// « Tout au même endroit » : les quatre piliers de Zayan, chacun avec une
// mini-interface d'exemple.

import { AlertTriangle, Globe, PackageCheck, Store, Users, Wallet } from 'lucide-react';
import type { ReactNode } from 'react';
import { SECTION_IDS } from '@/src/lib/presentation';

function Card({ icon, title, text, children }: { icon: ReactNode; title: string; text: string; children: ReactNode }) {
  return (
    <article className="flex flex-col overflow-hidden rounded-3xl bg-white ring-1 ring-neutral-200">
      <div className="p-7 pb-0 md:p-8 md:pb-0">
        <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-zayan/8 text-zayan">{icon}</span>
        <h3 className="mt-5 text-xl font-bold tracking-tight text-neutral-950">{title}</h3>
        <p className="mt-2 text-[15px] leading-relaxed text-neutral-600">{text}</p>
      </div>
      <div className="mt-auto px-7 pb-7 pt-6 md:px-8 md:pb-8" aria-hidden>
        <div className="rounded-2xl bg-zayan-soft p-4 ring-1 ring-neutral-200/70">{children}</div>
      </div>
    </article>
  );
}

const Row = ({ left, right, muted }: { left: ReactNode; right: ReactNode; muted?: string }) => (
  <div className="flex items-center justify-between gap-3 rounded-xl bg-white px-3.5 py-2.5 text-[13px] ring-1 ring-neutral-200/70">
    <span className="min-w-0">
      <span className="block truncate font-medium text-neutral-900">{left}</span>
      {muted && <span className="block text-xs text-neutral-500">{muted}</span>}
    </span>
    <span className="shrink-0 text-right">{right}</span>
  </div>
);

export default function Pillars() {
  return (
    <section id={SECTION_IDS.features} className="scroll-mt-16 bg-zayan-soft px-5 py-20 md:py-28">
      <div className="mx-auto max-w-6xl">
        <div className="max-w-2xl">
          <p className="text-sm font-semibold text-zayan">Fonctionnalités</p>
          <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-neutral-950 md:text-5xl">Tout votre commerce, au même endroit.</h2>
          <p className="mt-4 text-lg text-neutral-600">Une seule application pour vendre et gérer, en boutique comme en ligne.</p>
        </div>

        <div className="mt-12 grid gap-5 md:grid-cols-2">
          <Card icon={<Globe className="h-5 w-5" />} title="Vendre en ligne" text="Votre site à votre nom et votre place sur la marketplace Zayan. Vos clientes paient avec Wave ou à la livraison.">
            <div className="space-y-2">
              <Row left="Nouvelle commande · Aïssatou D." muted="Payée avec Wave" right={<span className="font-semibold text-neutral-900">12 500 FCFA</span>} />
              <Row left="Nouvelle commande · Mariama S." muted="Paiement à la livraison" right={<span className="font-semibold text-neutral-900">8 000 FCFA</span>} />
            </div>
          </Card>

          <Card icon={<Wallet className="h-5 w-5" />} title="Vendre en boutique" text="La caisse enregistre vos ventes au comptoir, au même endroit que vos commandes en ligne.">
            <div className="space-y-1.5 text-[13px]">
              <p className="flex justify-between text-neutral-700"><span>2 × Sérum éclat</span><span>15 000</span></p>
              <p className="flex justify-between text-neutral-700"><span>1 × Savon noir</span><span>2 500</span></p>
              <p className="flex justify-between border-t border-neutral-200 pt-2 font-bold text-neutral-950"><span>Total</span><span>17 500 FCFA</span></p>
              <span className="mt-2 flex h-9 items-center justify-center rounded-lg bg-zayan text-[13px] font-semibold text-white">Encaisser</span>
            </div>
          </Card>

          <Card
            icon={<PackageCheck className="h-5 w-5" />}
            title="Gérer sans tableur"
            text="Stock sur plusieurs emplacements, alertes de stock bas, clients, dépenses, rapports de ventes, factures, devis et avoirs."
          >
            <div className="space-y-2">
              <Row left="Beurre de karité 250 g" muted="Boutique Sacré-Cœur" right={<span className="text-neutral-700">24 en stock</span>} />
              <Row
                left="Huile de baobab 100 ml"
                muted="Dépôt Liberté 6"
                right={<span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-700"><AlertTriangle className="h-3 w-3" />2 restants</span>}
              />
            </div>
          </Card>

          <Card icon={<Users className="h-5 w-5" />} title="Votre équipe" text="Un compte pour chaque employé, avec seulement les accès dont il a besoin.">
            <div className="space-y-2">
              {[
                { name: 'Fatou', role: 'Caissière', access: ['Caisse'] },
                { name: 'Moussa', role: 'Gestionnaire', access: ['Commandes', 'Inventaire'] },
              ].map((person) => (
                <Row
                  key={person.name}
                  left={<span className="flex items-center gap-2"><span className="flex h-6 w-6 items-center justify-center rounded-full bg-zayan/10 text-[11px] font-bold text-zayan">{person.name[0]}</span>{person.name}</span>}
                  muted={person.role}
                  right={<span className="flex max-w-[9.5rem] flex-wrap justify-end gap-1">{person.access.map((a) => <span key={a} className="rounded-full bg-neutral-100 px-2 py-0.5 text-xs text-neutral-700">{a}</span>)}</span>}
                />
              ))}
              <p className="flex items-center gap-1.5 px-1 pt-1 text-xs text-neutral-500"><Store className="h-3.5 w-3.5" />Chacun se connecte avec ses identifiants.</p>
            </div>
          </Card>
        </div>
      </div>
    </section>
  );
}
