'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft, ArrowRight, BadgeCheck, Bolt, Check, CheckCircle2, ChevronDown, ImageIcon, Loader2,
  Lock, MessageCircle, PackageSearch, Repeat2, Rocket, ShieldCheck, Sparkles, Star, Store,
  Truck, UserRoundPlus, Wallet, Wand2,
} from 'lucide-react';
import { AnimatePresence } from 'framer-motion';
import GoogleSignInButton from '@/src/components/auth/GoogleSignInButton';
import AuthLoadingScreen from '@/src/components/auth/AuthLoadingScreen';
import { useSession } from '@/src/hooks/useSession';
import { useVendor } from '@/src/hooks/useVendor';
import { usePlans, type BillingPeriod, type Plan, type PlanCode } from '@/src/hooks/usePlans';
import { apiClient } from '@/src/lib/apiClient';
import { extractErrorMessage } from '@/src/lib/errors';

const cockpitInputClass =
  'w-full h-11 px-4 text-sm bg-white border border-cockpit-outline-variant/50 rounded-lg outline-none focus:border-cockpit-primary-container focus:ring-2 focus:ring-cockpit-primary-container/15 transition-colors font-cockpit-body text-cockpit-on-surface placeholder:text-cockpit-on-surface-variant/60';
const cockpitLabelClass = 'block text-sm font-medium text-cockpit-on-surface mb-1.5 font-cockpit-body';

const STEPS = ['Identité', 'Visuels', 'Paiement'] as const;

const fmt = (n: number) => n.toLocaleString('fr-FR');

/* ============================== Standalone header ============================== */

function LandingHeader({ isAuthenticated, onCta }: { isAuthenticated: boolean; onCta: () => void }) {
  const NAV = [
    { label: 'Fonctionnalités', href: '#fonctionnalites' },
    { label: 'Tarifs', href: '#tarifs' },
    { label: 'Témoignages', href: '#temoignages' },
    { label: 'FAQ', href: '#faq' },
  ];
  return (
    <header className="fixed top-0 inset-x-0 z-50 bg-cockpit-surface/85 backdrop-blur-xl shadow-[0_1px_8px_rgba(0,0,0,0.04)]">
      <div className="h-18 max-w-7xl mx-auto px-6 lg:px-12 flex items-center justify-between py-3">
        <Link href="/" className="flex items-center gap-1.5 group">
          <span className="font-cockpit-display text-2xl font-bold tracking-tight text-cockpit-on-surface transition-colors group-hover:text-cockpit-primary-container">
            Zayan
          </span>
          <span className="h-2 w-2 rounded-full bg-cockpit-primary-container" />
        </Link>
        <nav className="hidden lg:flex items-center gap-8">
          {NAV.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="text-sm font-semibold text-cockpit-on-surface-variant hover:text-cockpit-on-surface transition-colors font-cockpit-body"
            >
              {item.label}
            </a>
          ))}
        </nav>
        <div className="flex items-center gap-3">
          <Link
            href={isAuthenticated ? '/vendeur' : '/'}
            className="hidden sm:inline-flex items-center text-sm font-semibold text-cockpit-on-surface-variant hover:text-cockpit-on-surface transition-colors px-3 py-2 font-cockpit-body"
          >
            {isAuthenticated ? 'Mon espace' : 'Retour à Zayan'}
          </Link>
          <button
            type="button"
            onClick={onCta}
            className="inline-flex items-center justify-center text-sm font-semibold bg-cockpit-primary-container text-white px-5 py-2.5 rounded-full shadow-[0_4px_14px_rgba(190,24,93,0.28)] hover:bg-cockpit-primary transition-all active:scale-95 font-cockpit-body"
          >
            Créer ma boutique
          </button>
        </div>
      </div>
    </header>
  );
}

/* ============================== Hero ============================== */

function HeroSection({ onCta }: { onCta: () => void }) {
  return (
    <section className="relative w-full overflow-hidden bg-cockpit-surface-lowest pt-14 pb-20 lg:pt-20 lg:pb-28">
      <div className="absolute -top-32 left-1/2 -translate-x-1/2 w-[900px] h-[450px] bg-gradient-to-b from-cockpit-primary-fixed/40 via-cockpit-tertiary-container/15 to-transparent blur-3xl pointer-events-none rounded-full" />
      <div className="absolute top-1/3 -right-24 w-80 h-80 bg-cockpit-primary-fixed/25 blur-3xl pointer-events-none rounded-full" />
      <div className="absolute top-1/4 -left-24 w-80 h-80 bg-cockpit-secondary-container/40 blur-3xl pointer-events-none rounded-full" />

      <div className="relative max-w-7xl mx-auto px-6 lg:px-12 flex flex-col items-center text-center">
        <div className="inline-flex items-center gap-2.5 bg-cockpit-surface-low px-4 py-2 rounded-full shadow-sm mb-8">
          <span className="inline-block w-2 h-2 rounded-full bg-cockpit-primary-container animate-pulse" />
          <span className="text-xs font-semibold text-cockpit-on-surface-variant tracking-wide uppercase font-cockpit-body">
            La plateforme pour les commerçantes et commerçants africains
          </span>
        </div>

        <h1 className="font-cockpit-display text-4xl sm:text-5xl lg:text-6xl font-semibold text-cockpit-on-surface max-w-5xl tracking-tight leading-tight">
          Faites grandir votre <span className="italic text-cockpit-primary-container">business</span>, en ligne et en boutique.
        </h1>

        <p className="mt-6 max-w-3xl text-base sm:text-lg text-cockpit-on-surface-variant font-cockpit-body">
          Créez votre boutique en ligne en 5 minutes, encaissez par{' '}
          <strong className="text-cockpit-on-surface font-semibold">Wave</strong> et{' '}
          <strong className="text-cockpit-on-surface font-semibold">Orange Money</strong> sans commissions cachées,
          gérez vos stocks avec précision et propulsez vos ventes sur l&apos;écosystème Zayan.
        </p>

        <div className="mt-10 flex flex-col sm:flex-row items-center justify-center gap-4 w-full sm:w-auto">
          <button
            type="button"
            onClick={onCta}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-3 bg-cockpit-primary-container hover:bg-cockpit-primary text-white px-8 py-4 rounded-xl shadow-lg hover:shadow-xl font-semibold transition-all transform hover:-translate-y-0.5 active:scale-95 font-cockpit-body"
          >
            <Store className="w-5 h-5" />
            Créer ma boutique gratuitement
            <ArrowRight className="w-4 h-4" />
          </button>
          <a
            href="#fonctionnalites"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-cockpit-surface-container hover:bg-cockpit-surface-high text-cockpit-on-surface px-7 py-4 rounded-xl font-semibold transition-colors font-cockpit-body"
          >
            Découvrir les fonctionnalités
          </a>
        </div>

        <div className="mt-10 flex flex-wrap items-center justify-center gap-x-8 gap-y-3 text-sm text-cockpit-on-surface-variant font-cockpit-body">
          {[
            { icon: CheckCircle2, text: '0% de commission sur les ventes des formules abonnement' },
            { icon: Bolt, text: 'Paiements Wave & OM instantanés' },
            { icon: ShieldCheck, text: 'Sans compétence technique requise' },
            { icon: MessageCircle, text: 'Support réactif WhatsApp 7j/7' },
          ].map(({ icon: Icon, text }) => (
            <div key={text} className="flex items-center gap-2">
              <Icon className="w-4 h-4 text-cockpit-primary-container shrink-0" />
              <span>{text}</span>
            </div>
          ))}
        </div>

        {/* Hero visual — realistic dashboard frame */}
        <div className="relative w-full max-w-6xl mt-16 lg:mt-20">
          <div className="absolute -inset-2 bg-gradient-to-r from-cockpit-primary-fixed/40 via-cockpit-tertiary-container/25 to-cockpit-secondary-container/40 rounded-3xl blur-2xl -z-10 opacity-70" />
          <div className="w-full bg-cockpit-surface-lowest rounded-2xl shadow-2xl overflow-hidden text-left flex flex-col">
            <div className="bg-cockpit-surface-low px-5 py-3.5 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded-full bg-cockpit-error-container" />
                <span className="w-3 h-3 rounded-full bg-cockpit-secondary-container" />
                <span className="w-3 h-3 rounded-full bg-cockpit-secondary-container" />
                <span className="ml-4 text-xs text-cockpit-on-surface-variant hidden md:inline font-cockpit-body">
                  zayan-sn.com/vendeur
                </span>
              </div>
              <span className="inline-flex items-center gap-1.5 bg-cockpit-primary-container/10 text-cockpit-primary-container px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wide font-cockpit-body">
                <span className="w-1.5 h-1.5 rounded-full bg-cockpit-primary-container" />
                Boutique en ligne active
              </span>
            </div>

            <div className="relative bg-cockpit-primary-container px-8 py-7 text-white flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
              <div>
                <p className="text-[11px] uppercase tracking-wider mb-1 opacity-80 font-cockpit-body">Accueil / Dashboard Vendeur</p>
                <h2 className="font-cockpit-display text-xl lg:text-2xl font-bold">My Beard &amp; Face Dakar</h2>
                <p className="text-sm opacity-90 mt-1 font-cockpit-body">Formule Dalincor active • Prochain virement automatique aujourd&apos;hui 18:00</p>
              </div>
              <span className="bg-white text-cockpit-primary-container px-4 py-2 rounded-lg text-sm font-semibold shadow-sm font-cockpit-body">
                Voir ma vitrine live
              </span>
            </div>

            <div className="p-6 lg:p-8 bg-cockpit-surface-lowest flex flex-col gap-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  { label: 'Chiffre d’affaires', value: '439 900', unit: 'FCFA', delta: '+142.5% vs 30j', icon: Wallet },
                  { label: 'Commandes passées', value: '39', unit: 'ventes', delta: '+129.4% ce mois', icon: PackageSearch },
                  { label: 'Panier moyen', value: '11 279', unit: 'FCFA', delta: '+5.7% progression', icon: Sparkles },
                  { label: 'Clients fidélisés', value: '39', unit: 'comptes', delta: '100% récurrents', icon: BadgeCheck },
                ].map(({ label, value, unit, delta, icon: Icon }) => (
                  <div key={label} className="bg-cockpit-surface-low p-5 rounded-xl shadow-sm">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-cockpit-on-surface-variant font-cockpit-body">{label}</span>
                      <div className="w-8 h-8 rounded-lg bg-cockpit-primary-fixed flex items-center justify-center text-cockpit-primary-container">
                        <Icon className="w-4 h-4" />
                      </div>
                    </div>
                    <p className="mt-3 font-cockpit-display text-xl font-bold text-cockpit-on-surface">
                      {value} <span className="text-xs font-normal text-cockpit-on-surface-variant font-cockpit-body">{unit}</span>
                    </p>
                    <div className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-cockpit-primary-container font-cockpit-body">
                      <ArrowRight className="w-3 h-3 -rotate-45" />
                      <span>{delta}</span>
                    </div>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-cockpit-surface-low p-5 rounded-xl">
                  <h3 className="text-sm font-bold text-cockpit-on-surface font-cockpit-body">Ventes &amp; panier moyen (FCFA)</h3>
                  <p className="text-xs text-cockpit-on-surface-variant font-cockpit-body">Réceptions de fonds Wave &amp; OM</p>
                  <div className="h-32 w-full flex items-end gap-2 pt-4">
                    {[35, 55, 48, 82, 94, 70, 42, 20].map((h, i) => (
                      <div key={i} className="flex-1 flex flex-col items-center h-full justify-end">
                        <div
                          className="w-full rounded-t-sm bg-cockpit-primary-container"
                          style={{ height: `${h}%`, opacity: 0.3 + (h / 100) * 0.7 }}
                        />
                      </div>
                    ))}
                  </div>
                </div>
                <div className="bg-cockpit-surface-low p-5 rounded-xl">
                  <h3 className="text-sm font-bold text-cockpit-on-surface font-cockpit-body">Clients &amp; commandes livrées</h3>
                  <p className="text-xs text-cockpit-on-surface-variant font-cockpit-body">Dakar &amp; expéditions régionales</p>
                  <div className="h-32 w-full flex items-end gap-3 pt-4">
                    {[25, 45, 65, 88, 75].map((h, i) => (
                      <div key={i} className="flex-1 flex flex-col items-center h-full justify-end">
                        <div
                          className={`w-full rounded-t-sm ${h === 88 ? 'bg-cockpit-primary-container' : 'bg-cockpit-secondary'}`}
                          style={{ height: `${h}%` }}
                        />
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ============================== Trust bar ============================== */

function TrustBar() {
  const metrics = [
    { value: '1.8 Mrd', label: 'FCFA de volume traité', sub: 'En Afrique de l’Ouest & Centrale', accent: true },
    { value: '99.9%', label: 'Disponibilité système', sub: 'Zéro interruption d’encaissement', accent: false },
    { value: '< 15s', label: 'Temps d’encaissement', sub: 'Validation Mobile Money instantanée', accent: true },
    { value: '0 FCFA', label: 'Frais cachés', sub: 'Tarification transparente & fixe', accent: false },
  ];
  return (
    <section className="w-full bg-cockpit-surface-low py-16">
      <div className="max-w-7xl mx-auto px-6 lg:px-12 flex flex-col items-center">
        <p className="text-base text-cockpit-on-surface-variant text-center max-w-xl mb-10 font-cockpit-body">
          Plus de <strong className="text-cockpit-on-surface font-bold">1 200 marques, créateurs et instituts</strong> développent quotidiennement leur activité avec Zayan.
        </p>
        <div className="w-full grid grid-cols-1 md:grid-cols-4 gap-6 mb-12">
          {metrics.map((m) => (
            <div key={m.label} className="bg-cockpit-surface-lowest p-6 rounded-2xl shadow-sm text-center">
              <p className={`font-cockpit-display text-3xl font-bold ${m.accent ? 'text-cockpit-primary-container' : 'text-cockpit-on-surface'}`}>
                {m.value}
              </p>
              <p className="text-sm font-semibold text-cockpit-on-surface mt-1 font-cockpit-body">{m.label}</p>
              <p className="text-xs text-cockpit-on-surface-variant mt-0.5 font-cockpit-body">{m.sub}</p>
            </div>
          ))}
        </div>
        <div className="w-full flex flex-wrap items-center justify-center gap-8 md:gap-16 opacity-70 grayscale hover:grayscale-0 transition-all">
          {['MAISON DAKAR', 'KÉLIA BOTANICS', 'AFRO LABS', 'YAA BEUTIQUES', 'SAHARA ESSENCE'].map((name) => (
            <span key={name} className="font-cockpit-display text-lg font-bold tracking-widest text-cockpit-on-surface">
              {name}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ============================== 3 pillars ============================== */

function PillarsSection() {
  const pillars = [
    {
      num: '01', icon: Store, tint: 'bg-cockpit-primary-fixed text-cockpit-primary-container', accent: 'text-cockpit-primary-container',
      title: 'Zayan Boutique & E-commerce',
      text: 'Déployez un site e-commerce ultra-rapide optimisé pour smartphone. Intégrez vos fiches produits, gérez les variantes (tailles, senteurs, teintes) et diffusez votre lien personnalisé sur Instagram et WhatsApp.',
    },
    {
      num: '02', icon: Repeat2, tint: 'bg-cockpit-secondary-container text-cockpit-secondary', accent: 'text-cockpit-secondary',
      title: 'Zayan Marketplace',
      text: 'Bénéficiez d’une vitrine collective dédiée aux acheteurs de la sous-région et de la diaspora. Chaque produit publié peut être propulsé devant des dizaines de milliers de visiteurs ciblés.',
    },
    {
      num: '03', icon: Wand2, tint: 'bg-cockpit-tertiary-container/20 text-cockpit-tertiary', accent: 'text-cockpit-tertiary',
      title: 'Zayan Business Cockpit',
      text: 'Le centre névralgique de votre entreprise : inventaire synchronisé entre point de vente physique et boutique digitale, suivi des livreurs en temps réel et export de rapports financiers d’un clic.',
    },
  ];
  return (
    <section className="w-full bg-cockpit-surface-lowest py-20 lg:py-28">
      <div className="max-w-7xl mx-auto px-6 lg:px-12">
        <div className="flex flex-col md:flex-row md:items-end justify-between mb-14 gap-6">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-widest text-cockpit-primary-container bg-cockpit-primary-fixed/50 px-3 py-1 rounded-full font-cockpit-body">
              Écosystème unifié
            </span>
            <h2 className="font-cockpit-display text-3xl lg:text-4xl font-semibold text-cockpit-on-surface mt-3">
              Trois leviers indispensables. Une seule plateforme.
            </h2>
          </div>
          <p className="text-base text-cockpit-on-surface-variant max-w-md font-cockpit-body">
            Conçu pour dépasser les limitations du commerce traditionnel et offrir une expérience d&apos;achat fluide à vos clients.
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {pillars.map((p) => (
            <div
              key={p.num}
              className="group bg-cockpit-surface-low rounded-3xl p-8 flex flex-col hover:bg-cockpit-surface-container transition-all transform hover:-translate-y-1 shadow-sm"
            >
              <div className={`w-14 h-14 rounded-2xl flex items-center justify-center mb-6 ${p.tint}`}>
                <p.icon className="w-7 h-7" />
              </div>
              <span className={`text-[11px] font-bold uppercase tracking-wider font-cockpit-body ${p.accent}`}>Pilier {p.num}</span>
              <h3 className="font-cockpit-display text-xl font-bold text-cockpit-on-surface mt-2 mb-3">{p.title}</h3>
              <p className="text-sm text-cockpit-on-surface-variant font-cockpit-body">{p.text}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ============================== Bento features ============================== */

function FeaturesSection() {
  return (
    <section id="fonctionnalites" className="w-full bg-cockpit-surface py-20 lg:py-24 scroll-mt-20">
      <div className="max-w-7xl mx-auto px-6 lg:px-12">
        <div className="text-center max-w-3xl mx-auto mb-14">
          <span className="text-[11px] font-bold uppercase tracking-widest text-cockpit-primary-container bg-cockpit-primary-fixed/40 px-3 py-1 rounded-full font-cockpit-body">
            Fonctionnalités innovantes
          </span>
          <h2 className="font-cockpit-display text-3xl lg:text-4xl font-semibold text-cockpit-on-surface mt-3">
            Tout ce dont vous avez besoin pour vendre, sans complication.
          </h2>
          <p className="text-base text-cockpit-on-surface-variant mt-4 font-cockpit-body">
            Fini les échanges interminables sur WhatsApp pour demander le prix, envoyer un numéro Wave et attendre la capture d&apos;écran de confirmation.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="md:col-span-2 bg-cockpit-surface-lowest p-8 lg:p-10 rounded-3xl shadow-sm flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-6">
                <span className="text-[10px] font-bold uppercase bg-cockpit-primary-fixed text-cockpit-on-primary-container px-3 py-1 rounded-full font-cockpit-body">
                  0% commission additionnelle
                </span>
                <Wallet className="w-6 h-6 text-cockpit-primary-container" />
              </div>
              <h3 className="font-cockpit-display text-2xl font-bold text-cockpit-on-surface mb-3">
                Encaissement automatique Wave, Orange Money & Cartes
              </h3>
              <p className="text-sm text-cockpit-on-surface-variant max-w-xl font-cockpit-body">
                Vos clients paient directement via leur portefeuille favori. Le paiement est validé en moins de 15 secondes sans saisie manuelle. Vos fonds sont disponibles directement sur votre solde vendeur.
              </p>
            </div>
            <div className="mt-8 bg-cockpit-surface-low p-6 rounded-2xl flex flex-wrap items-center justify-around gap-6">
              {[
                { label: 'Wave', sub: 'Sénégal & Côte d’Ivoire', tint: 'bg-cockpit-secondary-container text-cockpit-primary-container' },
                { label: 'Orange Money', sub: 'UEMOA & CEMAC', tint: 'bg-cockpit-primary-fixed text-cockpit-on-primary-container' },
                { label: 'Visa / Mastercard', sub: 'Diaspora mondiale', tint: 'bg-cockpit-surface-highest text-cockpit-on-surface' },
              ].map((m) => (
                <div key={m.label} className="flex items-center gap-3">
                  <div className={`w-11 h-11 rounded-xl flex items-center justify-center font-bold text-sm font-cockpit-display ${m.tint}`}>
                    {m.label === 'Wave' ? 'W' : m.label === 'Orange Money' ? 'OM' : 'CB'}
                  </div>
                  <div>
                    <p className="text-sm font-bold text-cockpit-on-surface font-cockpit-body">{m.label}</p>
                    <p className="text-xs text-cockpit-on-surface-variant font-cockpit-body">{m.sub}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-cockpit-surface-lowest p-8 rounded-3xl shadow-sm flex flex-col justify-between">
            <div>
              <div className="w-12 h-12 rounded-xl bg-cockpit-secondary-container flex items-center justify-center text-cockpit-secondary mb-6">
                <PackageSearch className="w-6 h-6" />
              </div>
              <h3 className="font-cockpit-display text-xl font-bold text-cockpit-on-surface mb-2">Gestion des stocks intelligente</h3>
              <p className="text-sm text-cockpit-on-surface-variant font-cockpit-body">
                Ne tombez plus jamais en rupture imprévue. Recevez une notification WhatsApp automatique dès qu&apos;un produit passe sous le seuil critique.
              </p>
            </div>
            <div className="mt-6 bg-cockpit-surface-low p-4 rounded-xl">
              <div className="flex items-center justify-between text-xs font-semibold mb-2 font-cockpit-body">
                <span className="text-cockpit-on-surface">Sérum Éclat Rose</span>
                <span className="text-cockpit-error font-bold">Reste : 3 unités</span>
              </div>
              <div className="w-full bg-cockpit-surface-container h-2 rounded-full overflow-hidden">
                <div className="bg-cockpit-error h-full w-[15%]" />
              </div>
            </div>
          </div>

          <div className="bg-cockpit-surface-lowest p-8 rounded-3xl shadow-sm flex flex-col justify-between">
            <div>
              <div className="w-12 h-12 rounded-xl bg-cockpit-tertiary-container/20 flex items-center justify-center text-cockpit-tertiary mb-6">
                <Truck className="w-6 h-6" />
              </div>
              <h3 className="font-cockpit-display text-xl font-bold text-cockpit-on-surface mb-2">Livreurs locaux intégrés</h3>
              <p className="text-sm text-cockpit-on-surface-variant font-cockpit-body">
                Assignez vos courses en un geste à vos livreurs habituels à Dakar, avec confirmation SMS au client.
              </p>
            </div>
            <div className="mt-6 flex items-center gap-3 bg-cockpit-surface-low p-3.5 rounded-xl">
              <Truck className="w-5 h-5 text-cockpit-primary-container shrink-0" />
              <div className="text-xs font-cockpit-body">
                <p className="font-bold text-cockpit-on-surface">Course Dakar Plateau → Almadies</p>
                <p className="text-cockpit-secondary font-medium">Livreur en route • 24 min</p>
              </div>
            </div>
          </div>

          <div className="md:col-span-2 bg-cockpit-surface-lowest p-8 lg:p-10 rounded-3xl shadow-sm flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-6">
                <span className="text-[10px] font-bold uppercase bg-cockpit-secondary-container text-cockpit-on-secondary-container px-3 py-1 rounded-full font-cockpit-body">
                  Fidélisation clientèle
                </span>
                <UserRoundPlus className="w-6 h-6 text-cockpit-secondary" />
              </div>
              <h3 className="font-cockpit-display text-2xl font-bold text-cockpit-on-surface mb-3">Carnet d&apos;adresses & Relances automatiques</h3>
              <p className="text-sm text-cockpit-on-surface-variant max-w-xl font-cockpit-body">
                Chaque client ayant commandé est automatiquement enregistré avec son numéro et son historique d&apos;achats. Relancez les paniers abandonnés directement via WhatsApp.
              </p>
            </div>
            <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-4 bg-cockpit-surface-low rounded-xl">
                <p className="text-xs text-cockpit-on-surface-variant font-cockpit-body">Taux de récupération paniers</p>
                <p className="font-cockpit-display text-lg font-bold text-cockpit-primary-container mt-1">+34.8%</p>
              </div>
              <div className="p-4 bg-cockpit-surface-low rounded-xl">
                <p className="text-xs text-cockpit-on-surface-variant font-cockpit-body">Délai moyen de réponse client</p>
                <p className="font-cockpit-display text-lg font-bold text-cockpit-on-surface mt-1">&lt; 3 minutes</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ============================== 4 steps ============================== */

function HowItWorksSection() {
  const steps = [
    { num: '01', icon: UserRoundPlus, tint: 'bg-cockpit-primary-fixed text-cockpit-primary-container', numTint: 'text-cockpit-primary-fixed', title: 'Inscription en 60s', text: 'Inscrivez-vous en un instant avec votre compte Google.', tag: 'GRATUIT • SANS CARTE BANCAIRE', tagTint: 'text-cockpit-primary-container' },
    { num: '02', icon: Sparkles, tint: 'bg-cockpit-secondary-container text-cockpit-secondary', numTint: 'text-cockpit-secondary', title: 'Choisissez votre formule', text: 'Profitez d’un essai complet de 7 jours pour tester toutes les fonctionnalités sans engagement.', tag: 'ESSAI LIBRE 7 JOURS', tagTint: 'text-cockpit-secondary' },
    { num: '03', icon: Store, tint: 'bg-cockpit-tertiary-container/20 text-cockpit-tertiary', numTint: 'text-cockpit-tertiary-container', title: 'Configurez votre catalogue', text: 'Téléchargez vos photos, définissez vos tarifs en FCFA et activez votre compte Wave/OM marchand.', tag: 'ENCAISSEMENT INSTANTANÉ', tagTint: 'text-cockpit-tertiary' },
    { num: '04', icon: Rocket, tint: 'bg-cockpit-surface-highest text-cockpit-on-surface', numTint: 'text-cockpit-outline-variant', title: 'Vendez et encaissez', text: 'Partagez votre lien boutique à vos clients et gérez vos commandes depuis votre Cockpit Zayan.', tag: 'RECOMMANDÉ PAR 1 200+ MARQUES', tagTint: 'text-cockpit-on-surface' },
  ];
  return (
    <section className="w-full bg-cockpit-surface-lowest py-20 lg:py-28">
      <div className="max-w-7xl mx-auto px-6 lg:px-12">
        <div className="text-center max-w-2xl mx-auto mb-16">
          <span className="text-[11px] font-bold uppercase tracking-widest text-cockpit-primary-container bg-cockpit-primary-fixed/50 px-3 py-1 rounded-full font-cockpit-body">
            Parcours fluide
          </span>
          <h2 className="font-cockpit-display text-3xl lg:text-4xl font-semibold text-cockpit-on-surface mt-3">
            De l&apos;inscription à vos premières ventes en 4 étapes.
          </h2>
          <p className="text-base text-cockpit-on-surface-variant mt-3 font-cockpit-body">
            Aucun code, aucune attente de validation bancaire. Vous êtes opérationnel le jour même.
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
          {steps.map((s) => (
            <div key={s.num} className="bg-cockpit-surface-low p-7 rounded-3xl flex flex-col justify-between shadow-sm">
              <div>
                <div className="flex items-center justify-between mb-8">
                  <span className={`font-cockpit-display text-3xl font-bold ${s.numTint}`}>{s.num}</span>
                  <span className={`w-10 h-10 rounded-full flex items-center justify-center ${s.tint}`}>
                    <s.icon className="w-5 h-5" />
                  </span>
                </div>
                <h3 className="text-base font-bold text-cockpit-on-surface mb-2 font-cockpit-body">{s.title}</h3>
                <p className="text-sm text-cockpit-on-surface-variant font-cockpit-body">{s.text}</p>
              </div>
              <p className={`mt-8 pt-4 text-[10px] font-bold uppercase tracking-wider font-cockpit-body ${s.tagTint}`}>{s.tag}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ============================== Pricing (real plan data) ============================== */

function PricingSection({ plans, isLoading, onSelect }: { plans: Plan[]; isLoading: boolean; onSelect: (code: PlanCode, billing: BillingPeriod) => void }) {
  const [billing, setBilling] = useState<BillingPeriod>('MONTH');
  const anyAnnual = plans.some((p) => p.price_year != null);

  return (
    <section id="tarifs" className="w-full bg-cockpit-surface py-20 lg:py-28 scroll-mt-20">
      <div className="max-w-7xl mx-auto px-6 lg:px-12">
        <div className="text-center max-w-3xl mx-auto mb-14">
          <span className="text-[11px] font-bold uppercase tracking-widest text-cockpit-primary-container bg-cockpit-primary-fixed/50 px-3 py-1 rounded-full font-cockpit-body">
            Tarification claire
          </span>
          <h2 className="font-cockpit-display text-3xl lg:text-4xl font-semibold text-cockpit-on-surface mt-3">
            Une offre qui évolue avec votre activité.
          </h2>
          <p className="text-base text-cockpit-on-surface-variant mt-4 font-cockpit-body">
            Zéro frais d&apos;installation. Changez de formule à tout moment.
          </p>

          {anyAnnual && (
            <div className="mt-8 inline-flex items-center bg-cockpit-surface-low p-1.5 rounded-full shadow-inner">
              {(['MONTH', 'YEAR'] as const).map((b) => (
                <button
                  key={b}
                  type="button"
                  onClick={() => setBilling(b)}
                  className={`px-6 py-2 rounded-full text-sm font-semibold transition-all font-cockpit-body flex items-center gap-2 ${
                    billing === b ? 'bg-cockpit-surface-lowest text-cockpit-on-surface shadow-sm' : 'text-cockpit-on-surface-variant hover:text-cockpit-on-surface'
                  }`}
                >
                  <span>{b === 'MONTH' ? 'Facturation mensuelle' : 'Facturation annuelle'}</span>
                  {b === 'YEAR' && (
                    <span className="text-[10px] bg-cockpit-primary-container text-white px-2 py-0.5 rounded-full font-bold">-20%</span>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>

        {isLoading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="h-6 w-6 animate-spin text-cockpit-on-surface-variant" />
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-6 items-stretch">
            {plans.map((plan) => {
              const featured = plan.recommended;
              const once = plan.billing === 'ONCE';
              const annualHere = !once && billing === 'YEAR' && plan.price_year != null;
              const displayPrice = once ? plan.price_once ?? 0 : annualHere ? plan.price_year! : plan.price_month ?? 0;
              const perMonthAnnual = annualHere && plan.annual_months_billed ? Math.round(plan.price_year! / 12) : null;

              return (
                <div
                  key={plan.code}
                  className={`relative bg-cockpit-surface-lowest rounded-3xl p-7 flex flex-col justify-between transition-shadow ${
                    featured ? 'shadow-xl ring-2 ring-cockpit-primary-container lg:-translate-y-2' : 'shadow-sm hover:shadow-md'
                  }`}
                >
                  {featured && (
                    <div className="absolute -top-4 left-1/2 -translate-x-1/2 bg-cockpit-primary-container text-white text-[10px] font-bold px-4 py-1.5 rounded-full shadow-md uppercase tracking-wider whitespace-nowrap font-cockpit-body">
                      Le plus populaire
                    </div>
                  )}
                  <div>
                    <h3 className="font-cockpit-display text-xl font-bold text-cockpit-on-surface">{plan.name}</h3>
                    <p className="text-xs text-cockpit-on-surface-variant mt-1 font-cockpit-body">{plan.tagline}</p>

                    <div className="my-5">
                      <div className="flex items-baseline gap-1">
                        <span className={`font-cockpit-display text-3xl font-bold ${featured ? 'text-cockpit-primary-container' : 'text-cockpit-on-surface'}`}>
                          {fmt(displayPrice)}
                        </span>
                        <span className="text-sm text-cockpit-on-surface-variant font-cockpit-body">
                          FCFA{once ? ' une fois' : annualHere ? ' /an' : ' /mois'}
                        </span>
                      </div>
                      {once ? (
                        <p className="text-xs font-medium text-cockpit-primary-container mt-1 font-cockpit-body">
                          + {plan.commission_rate}% par vente · aucun abonnement
                        </p>
                      ) : perMonthAnnual ? (
                        <p className="text-xs font-medium text-cockpit-primary-container mt-1 font-cockpit-body">
                          ≈ {fmt(perMonthAnnual)} FCFA/mois
                        </p>
                      ) : (
                        <p className="text-xs text-cockpit-on-surface-variant mt-1 font-cockpit-body">7 jours d&apos;essai gratuit</p>
                      )}
                    </div>

                    <ul className="space-y-3 text-left">
                      {plan.highlights.map((h) => (
                        <li key={h} className="flex items-start gap-2.5 text-sm text-cockpit-on-surface font-cockpit-body">
                          <Check className="mt-0.5 h-4 w-4 shrink-0 text-cockpit-primary-container" />
                          <span>{h}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <button
                    type="button"
                    onClick={() => onSelect(plan.code, billing)}
                    className={`mt-7 w-full inline-flex items-center justify-center py-3 px-6 rounded-xl text-sm font-semibold transition-colors font-cockpit-body ${
                      featured
                        ? 'bg-cockpit-primary-container hover:bg-cockpit-primary text-white shadow-lg'
                        : 'bg-cockpit-surface-container hover:bg-cockpit-surface-high text-cockpit-on-surface'
                    }`}
                  >
                    Choisir {plan.name}
                  </button>
                </div>
              );
            })}
          </div>
        )}

        <div className="mt-12 bg-cockpit-surface-low rounded-2xl p-6 lg:p-8 flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-cockpit-primary-fixed flex items-center justify-center text-cockpit-primary-container shrink-0">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <h4 className="text-base font-bold text-cockpit-on-surface font-cockpit-body">Inclus dans absolument toutes nos formules</h4>
              <p className="text-sm text-cockpit-on-surface-variant font-cockpit-body">
                Zéro frais d&apos;installation, cryptage bancaire SSL, QR codes en boutique et hébergement haute performance illimité.
              </p>
            </div>
          </div>
          <a href="#faq" className="shrink-0 text-sm font-semibold text-cockpit-primary-container hover:underline flex items-center gap-1 font-cockpit-body">
            <span>Consulter les détails</span>
            <ArrowRight className="w-4 h-4" />
          </a>
        </div>
      </div>
    </section>
  );
}

/* ============================== Testimonials ============================== */

function TestimonialsSection() {
  const cases = [
    {
      initials: 'AD', quote: '« Avant Zayan, nous passions 4 heures par jour à confirmer les virements Wave manuellement sur WhatsApp. Aujourd’hui, 85% de nos commandes sont payées et transmises aux livreurs sans la moindre intervention humaine. »',
      name: 'Aïssatou Diallo', role: 'Fondatrice, Nafi Botanics (Dakar)', stat: '+145% de CA en 4 mois',
    },
    {
      initials: 'JK', quote: '« La vitrine Zayan nous a permis de toucher toute la diaspora en France et aux États-Unis. Ils commandent pour leurs familles à Abidjan avec leur carte de crédit, et nous sommes réglés directement en FCFA. »',
      name: 'Jean-Marc Kouassi', role: 'Directeur, Parfumerie d’Ivoire (Abidjan)', stat: '650+ commandes traitées',
    },
    {
      initials: 'FB', quote: '« L’option de réservation avec acompte de 30% via Wave a totalement éliminé nos rendez-vous non honorés. Notre taux de présence en salon est passé à 99%. Une véritable révolution. »',
      name: 'Fatou Bamba', role: 'Gérante, L’Atelier Glow (Plateau)', stat: '0 désistement non indemnisé',
    },
  ];
  return (
    <section id="temoignages" className="w-full bg-cockpit-surface-lowest py-20 lg:py-28 scroll-mt-20">
      <div className="max-w-7xl mx-auto px-6 lg:px-12">
        <div className="flex flex-col md:flex-row md:items-end justify-between mb-14 gap-6">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-widest text-cockpit-primary-container bg-cockpit-primary-fixed/50 px-3 py-1 rounded-full font-cockpit-body">
              Résultats éprouvés
            </span>
            <h2 className="font-cockpit-display text-3xl lg:text-4xl font-semibold text-cockpit-on-surface mt-3">
              Ils ont transformé leur passion en entreprise pérenne.
            </h2>
          </div>
          <p className="text-base text-cockpit-on-surface-variant max-w-md font-cockpit-body">
            Découvrez comment des créateurs et gérants africains automatisent leur quotidien grâce à l&apos;écosystème Zayan.
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {cases.map((c) => (
            <div key={c.name} className="bg-cockpit-surface-low p-8 rounded-3xl flex flex-col justify-between shadow-sm">
              <div>
                <div className="flex items-center gap-1 text-cockpit-primary-container mb-6">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <Star key={i} className="w-4 h-4 fill-current" />
                  ))}
                </div>
                <p className="text-sm text-cockpit-on-surface italic mb-6 font-cockpit-body">{c.quote}</p>
              </div>
              <div className="pt-6 flex items-center gap-4">
                <div className="w-12 h-12 rounded-full bg-cockpit-primary-container/15 text-cockpit-primary-container flex items-center justify-center font-bold text-sm shrink-0 font-cockpit-body">
                  {c.initials}
                </div>
                <div>
                  <p className="text-sm font-bold text-cockpit-on-surface font-cockpit-body">{c.name}</p>
                  <p className="text-xs text-cockpit-on-surface-variant font-cockpit-body">{c.role}</p>
                  <span className="text-xs font-bold text-cockpit-primary-container font-cockpit-body">{c.stat}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ============================== FAQ ============================== */

function FaqSection() {
  const [openId, setOpenId] = useState<string | null>(null);
  const faqs = [
    { id: 'f1', q: 'Comment s’effectue le versement de mes ventes Wave et Orange Money ?', a: 'Les fonds payés par vos clients sont crédités directement sur votre compte marchand dédié. Vous pouvez déclencher des retraits automatiques directement vers votre numéro Wave ou Orange Money habituel, sans frais cachés.' },
    { id: 'f2', q: 'Dois-je savoir coder ou posséder un ordinateur ?', a: 'Absolument pas. Zayan est conçu en priorité pour être utilisé depuis un simple smartphone. Vous prenez vos produits en photo, entrez votre prix et votre boutique est instantanément accessible sur le web.' },
    { id: 'f3', q: 'Y a-t-il un engagement de durée ?', a: 'Aucun engagement. Vous pouvez stopper votre abonnement ou changer de formule à tout moment depuis votre espace vendeur. Vos données clients et l’historique de vos commandes restent votre propriété exclusive.' },
    { id: 'f4', q: 'Comment fonctionne l’intégration avec mes livreurs locaux ?', a: 'Dès qu’une commande est confirmée et payée, vous recevez un récapitulatif avec l’adresse exacte et le numéro du client. Vous pouvez transmettre la course en un clic à votre livreur attitré.' },
  ];
  return (
    <section id="faq" className="w-full bg-cockpit-surface py-20 scroll-mt-20">
      <div className="max-w-4xl mx-auto px-6 lg:px-12">
        <div className="text-center mb-14">
          <span className="text-[11px] font-bold uppercase tracking-widest text-cockpit-primary-container bg-cockpit-primary-fixed/50 px-3 py-1 rounded-full font-cockpit-body">
            Foire aux questions
          </span>
          <h2 className="font-cockpit-display text-3xl lg:text-4xl font-semibold text-cockpit-on-surface mt-3">
            Tout savoir avant de vous lancer.
          </h2>
        </div>
        <div className="space-y-4">
          {faqs.map((f) => {
            const open = openId === f.id;
            return (
              <div
                key={f.id}
                onClick={() => setOpenId(open ? null : f.id)}
                className="bg-cockpit-surface-lowest rounded-2xl p-6 shadow-sm cursor-pointer"
              >
                <div className="flex items-center justify-between gap-4">
                  <h3 className="text-base font-semibold text-cockpit-on-surface font-cockpit-body">{f.q}</h3>
                  <ChevronDown className={`w-5 h-5 text-cockpit-primary-container shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
                </div>
                {open && <p className="mt-4 pt-4 border-t border-cockpit-outline-variant/20 text-sm text-cockpit-on-surface-variant font-cockpit-body">{f.a}</p>}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/* ============================== Final CTA ============================== */

function FinalCtaSection({ onCta }: { onCta: () => void }) {
  return (
    <section className="w-full bg-cockpit-surface-lowest py-16">
      <div className="max-w-7xl mx-auto px-6 lg:px-12">
        <div className="relative bg-[#2e3132] rounded-3xl p-10 lg:p-16 text-white overflow-hidden shadow-2xl flex flex-col items-center text-center">
          <div className="absolute -top-32 -right-32 w-96 h-96 bg-cockpit-primary-container/40 rounded-full blur-3xl pointer-events-none" />
          <div className="absolute -bottom-32 -left-32 w-96 h-96 bg-cockpit-tertiary-container/30 rounded-full blur-3xl pointer-events-none" />
          <span className="relative z-10 text-[11px] font-bold uppercase tracking-widest text-cockpit-primary-fixed bg-white/10 px-3.5 py-1.5 rounded-full mb-6 font-cockpit-body">
            Commencez aujourd&apos;hui sans risque
          </span>
          <h2 className="relative z-10 font-cockpit-display text-3xl sm:text-4xl lg:text-5xl font-semibold max-w-3xl leading-tight">
            Prêt à faire passer votre commerce à la vitesse supérieure ?
          </h2>
          <p className="relative z-10 mt-6 text-base text-white/80 max-w-2xl font-cockpit-body">
            Rejoignez la nouvelle génération de marques et créateurs qui bâtissent le futur du commerce en Afrique. Essai gratuit de 7 jours, sans carte de crédit requise.
          </p>
          <div className="relative z-10 mt-10 flex flex-col sm:flex-row items-center gap-4 w-full sm:w-auto">
            <button
              type="button"
              onClick={onCta}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-3 bg-cockpit-primary-container hover:bg-cockpit-primary text-white px-8 py-4 rounded-xl font-semibold shadow-xl hover:shadow-2xl transition-all transform hover:-translate-y-0.5 active:scale-95 font-cockpit-body"
            >
              <Rocket className="w-5 h-5" />
              Ouvrir ma boutique maintenant
            </button>
            <a
              href="https://wa.me/"
              target="_blank"
              rel="noopener noreferrer"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-white/10 hover:bg-white/20 text-white px-6 py-4 rounded-xl font-semibold transition-colors font-cockpit-body"
            >
              <MessageCircle className="w-5 h-5 text-cockpit-primary-fixed" />
              Parler à un conseiller WhatsApp
            </a>
          </div>
          <p className="relative z-10 mt-8 text-xs text-white/60 font-cockpit-body">
            Configuration rapide en 5 minutes • Assistance humaine dédiée 7j/7
          </p>
        </div>
      </div>
    </section>
  );
}

/* ============================== Footer ============================== */

function LandingFooter() {
  const columns = [
    { title: 'Produit', links: ['Boutique en ligne', 'Gestion des stocks', 'Grille tarifaire', 'Catalogue vendeurs'] },
    { title: 'Écosystème', links: ['Marketplace panafricaine', 'Dashboard commerçant', 'Intégrations logistique'] },
    { title: 'Ressources', links: ['Centre d’aide & FAQ', 'API Wave, OM & Cartes', 'Études de cas'] },
    { title: 'Entreprise', links: ['Notre mission', 'Carrières', 'Contact partenariats'] },
  ];
  return (
    <footer className="w-full bg-cockpit-surface-low">
      <div className="max-w-7xl mx-auto px-6 lg:px-12 pt-16 pb-12">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 gap-10 mb-16">
          <div className="lg:col-span-2 space-y-4">
            <span className="inline-flex items-center gap-1.5">
              <span className="font-cockpit-display text-xl font-bold text-cockpit-on-surface">Zayan</span>
              <span className="h-2 w-2 rounded-full bg-cockpit-primary-container" />
            </span>
            <p className="text-sm text-cockpit-on-surface-variant max-w-sm font-cockpit-body">
              L&apos;infrastructure de commerce unifié conçue pour propulser les marques indépendantes, créateurs et entreprises africaines.
            </p>
            <div className="flex items-center gap-3 pt-2">
              <Lock className="w-5 h-5 text-cockpit-primary-container" />
              <span className="text-xs font-semibold text-cockpit-secondary font-cockpit-body">Sécurisé par chiffrement bancaire de bout en bout</span>
            </div>
          </div>
          {columns.map((col) => (
            <div key={col.title} className="space-y-3">
              <p className="text-sm font-bold text-cockpit-on-surface font-cockpit-body">{col.title}</p>
              <ul className="space-y-2.5">
                {col.links.map((l) => (
                  <li key={l} className="text-sm text-cockpit-on-surface-variant hover:text-cockpit-on-surface transition-colors font-cockpit-body">
                    {l}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="pt-8 border-t border-cockpit-outline-variant/20 flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="flex flex-wrap items-center gap-3">
            {['FCFA (XOF)', 'Paiements protégés', 'Afrique & diaspora'].map((t) => (
              <span key={t} className="text-xs font-semibold text-cockpit-on-surface bg-cockpit-surface-container px-3 py-1.5 rounded-xl font-cockpit-body">
                {t}
              </span>
            ))}
          </div>
          <div className="flex items-center gap-6 text-sm text-cockpit-on-surface-variant font-cockpit-body">
            <span>© {new Date().getFullYear()} Zayan. Tous droits réservés.</span>
          </div>
        </div>
      </div>
    </footer>
  );
}

/* ============================== Sign-up flow (existing logic, restyled) ============================== */

const SELLING_POINTS = [
  { icon: Rocket, title: 'En ligne en 2 minutes', text: 'Pas de validation, pas d’attente. Votre boutique est visible dès la création.' },
  { icon: Wallet, title: 'Paiements directs', text: 'Les acheteurs vous règlent sur votre numéro Wave. Zayan ne touche pas à votre argent.' },
  { icon: ShieldCheck, title: 'Commandes sur WhatsApp', text: 'Chaque commande vous arrive directement sur votre WhatsApp, prête à préparer.' },
];

function IntroScreen({ onCredential, error }: { onCredential: (c: string) => void; error: string | null }) {
  return (
    <div className="grid gap-10 md:grid-cols-2 md:gap-14 items-center">
      <div>
        <span className="inline-flex items-center gap-2 rounded-full bg-cockpit-primary-container/10 px-3 py-1 text-xs font-semibold text-cockpit-primary-container font-cockpit-body">
          <Store className="h-3.5 w-3.5" />
          Espace vendeur
        </span>
        <h2 className="mt-4 font-cockpit-display text-3xl font-bold leading-tight text-cockpit-on-surface md:text-[34px]">
          Vendez vos produits sur Zayan
        </h2>
        <p className="mt-3 text-cockpit-on-surface-variant font-cockpit-body">
          Créez votre boutique gratuitement et commencez à recevoir des commandes dès aujourd&apos;hui.
          Connectez-vous avec Google pour démarrer.
        </p>

        <div className="mt-8">
          <GoogleSignInButton onCredential={onCredential} text="signup_with" width={320} />
          {error && <p className="mt-3 text-sm text-cockpit-error font-cockpit-body">{error}</p>}
          <p className="mt-3 text-xs text-cockpit-on-surface-variant font-cockpit-body">
            En continuant, vous acceptez les conditions d&apos;utilisation de Zayan.
          </p>
        </div>
      </div>

      <ul className="space-y-5 rounded-2xl border border-cockpit-outline-variant/30 bg-cockpit-surface-low p-6 md:p-8">
        {SELLING_POINTS.map(({ icon: Icon, title, text }) => (
          <li key={title} className="flex gap-4">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-cockpit-primary-container/10 text-cockpit-primary-container">
              <Icon className="h-5 w-5" />
            </span>
            <div>
              <p className="font-semibold text-cockpit-on-surface font-cockpit-body">{title}</p>
              <p className="text-sm text-cockpit-on-surface-variant font-cockpit-body">{text}</p>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function StepIndicator({ current }: { current: number }) {
  return (
    <div className="mb-8">
      <div className="flex items-center justify-between">
        {STEPS.map((label, i) => {
          const done = i < current;
          const active = i === current;
          return (
            <div key={label} className="flex flex-1 items-center last:flex-none">
              <div className="flex items-center gap-2">
                <span
                  className={`flex h-8 w-8 items-center justify-center rounded-full border text-sm font-semibold transition-colors font-cockpit-body ${
                    done
                      ? 'border-cockpit-primary-container bg-cockpit-primary-container text-white'
                      : active
                        ? 'border-cockpit-primary-container text-cockpit-primary-container'
                        : 'border-cockpit-outline-variant/50 text-cockpit-on-surface-variant'
                  }`}
                >
                  {done ? <Check className="h-4 w-4" /> : i + 1}
                </span>
                <span className={`hidden text-sm font-medium sm:block font-cockpit-body ${active || done ? 'text-cockpit-on-surface' : 'text-cockpit-on-surface-variant'}`}>
                  {label}
                </span>
              </div>
              {i < STEPS.length - 1 && (
                <span className={`mx-3 h-px flex-1 ${done ? 'bg-cockpit-primary-container' : 'bg-cockpit-outline-variant/30'}`} />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function ImagePicker({
  id, label, hint, shape, file, onChange, required,
}: {
  id: string;
  label: string;
  hint: string;
  shape: 'circle' | 'wide';
  file: File | null;
  onChange: (f: File | null) => void;
  required?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const preview = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  return (
    <div>
      <label htmlFor={id} className={cockpitLabelClass}>
        {label} {required ? <span className="text-cockpit-error">*</span> : <span className="font-normal text-cockpit-on-surface-variant">(optionnel)</span>}
      </label>
      <div className="flex items-center gap-4">
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className={`relative flex shrink-0 items-center justify-center overflow-hidden border border-dashed border-cockpit-outline-variant/50 bg-cockpit-surface-low text-cockpit-on-surface-variant transition-colors hover:border-cockpit-primary-container ${
            shape === 'circle' ? 'h-20 w-20 rounded-full' : 'h-20 w-36 rounded-lg'
          }`}
        >
          {preview ? (
            <Image src={preview} alt="" fill className="object-cover" unoptimized />
          ) : (
            <ImageIcon className="h-6 w-6" />
          )}
        </button>
        <div className="min-w-0 text-sm text-cockpit-on-surface-variant font-cockpit-body">
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="font-semibold text-cockpit-primary-container hover:underline"
          >
            {file ? 'Changer' : 'Choisir un fichier'}
          </button>
          {file && (
            <button type="button" onClick={() => onChange(null)} className="ml-3 hover:underline">
              Retirer
            </button>
          )}
          <p className="mt-1 text-xs">{hint}</p>
        </div>
      </div>
      <input
        ref={inputRef}
        id={id}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => onChange(e.target.files?.[0] ?? null)}
      />
    </div>
  );
}

function OnboardingWizard({
  firstName, plan, billing, planName, onChangePlan,
}: {
  firstName: string;
  plan: PlanCode;
  billing: BillingPeriod;
  planName: string;
  onChangePlan: () => void;
}) {
  const router = useRouter();
  const { refresh: refreshVendor } = useVendor();

  const [step, setStep] = useState(0);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [logo, setLogo] = useState<File | null>(null);
  const [banner, setBanner] = useState<File | null>(null);
  const [waveNumber, setWaveNumber] = useState('');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [sameNumber, setSameNumber] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cleanPhone = (v: string) => v.replace(/[\s.-]/g, '');
  const effectiveWhatsapp = sameNumber ? waveNumber : whatsappNumber;

  const stepValid = [
    name.trim().length >= 2 && description.trim().length >= 10,
    Boolean(logo),
    cleanPhone(waveNumber).length >= 9 && cleanPhone(effectiveWhatsapp).length >= 9,
  ][step];

  const handleSubmit = async () => {
    setError(null);
    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append('name', name.trim());
      fd.append('description', description.trim());
      if (logo) fd.append('logo', logo);
      if (banner) fd.append('banner', banner);
      fd.append('wave_number', cleanPhone(waveNumber));
      fd.append('whatsapp_number', cleanPhone(effectiveWhatsapp));
      fd.append('plan', plan);
      fd.append('plan_billing_period', billing);
      await apiClient.post('/vendors/', fd);
      await refreshVendor();
      router.replace('/vendeur');
    } catch (err) {
      setError(extractErrorMessage(err, 'Une erreur est survenue lors de la création de votre boutique.'));
      setSubmitting(false);
    }
  };

  const next = () => {
    if (step < STEPS.length - 1) setStep((s) => s + 1);
    else void handleSubmit();
  };

  return (
    <div className="mx-auto max-w-xl">
      <p className="text-sm text-cockpit-on-surface-variant font-cockpit-body">Bonjour {firstName || 'et bienvenue'} 👋</p>
      <h2 className="mt-1 font-cockpit-display text-2xl font-bold text-cockpit-on-surface">Créons votre boutique</h2>
      <p className="mt-1 text-sm text-cockpit-on-surface-variant font-cockpit-body">Trois étapes rapides. Vous pourrez tout modifier plus tard.</p>

      <p className="mt-3 text-sm text-cockpit-on-surface-variant font-cockpit-body">
        Offre&nbsp;: <span className="font-semibold text-cockpit-on-surface">{planName}</span>
        <span className="mx-1.5">·</span>
        {plan === 'DIANKH_BI'
          ? 'inscription unique + 6% par vente'
          : `${billing === 'YEAR' ? 'annuel' : 'mensuel'} · 7 j d’essai`}
        <button type="button" onClick={onChangePlan} className="ml-2 font-semibold text-cockpit-primary-container hover:underline">
          Modifier
        </button>
      </p>

      <div className="mt-8 rounded-2xl border border-cockpit-outline-variant/30 bg-cockpit-surface-lowest p-6 md:p-8">
        <StepIndicator current={step} />

        {step === 0 && (
          <div className="space-y-4">
            <div>
              <label htmlFor="shop-name" className={cockpitLabelClass}>
                Nom de la boutique <span className="text-cockpit-error">*</span>
              </label>
              <input
                id="shop-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex : Awa Cosmetics"
                className={cockpitInputClass}
                autoFocus
              />
            </div>
            <div>
              <label htmlFor="shop-desc" className={cockpitLabelClass}>
                Description courte <span className="text-cockpit-error">*</span>
              </label>
              <textarea
                id="shop-desc"
                value={description}
                onChange={(e) => setDescription(e.target.value.slice(0, 200))}
                rows={3}
                placeholder="Présentez votre boutique en une phrase ou deux."
                className={`${cockpitInputClass} h-auto resize-none py-2`}
              />
              <p className="mt-1 text-right text-xs text-cockpit-on-surface-variant font-cockpit-body">{description.length}/200</p>
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-6">
            <ImagePicker
              id="shop-logo"
              label="Logo de la boutique"
              hint="Carré, format JPG ou PNG. Visible partout sur Zayan."
              shape="circle"
              file={logo}
              onChange={setLogo}
              required
            />
            <ImagePicker
              id="shop-banner"
              label="Bannière"
              hint="Image large affichée en haut de votre boutique."
              shape="wide"
              file={banner}
              onChange={setBanner}
            />
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <div>
              <label htmlFor="wave-number" className={cockpitLabelClass}>
                Numéro Wave <span className="text-cockpit-error">*</span>
              </label>
              <input
                id="wave-number"
                type="tel"
                value={waveNumber}
                onChange={(e) => setWaveNumber(e.target.value)}
                placeholder="77 123 45 67"
                className={cockpitInputClass}
                autoFocus
              />
              <p className="mt-1 text-xs text-cockpit-on-surface-variant font-cockpit-body">C&apos;est sur ce numéro que les acheteurs vous paient.</p>
            </div>
            <label className="flex items-center gap-2 text-sm text-cockpit-on-surface-variant font-cockpit-body">
              <input
                type="checkbox"
                checked={sameNumber}
                onChange={(e) => setSameNumber(e.target.checked)}
                className="h-4 w-4 accent-cockpit-primary-container"
              />
              Mon numéro WhatsApp est le même
            </label>
            {!sameNumber && (
              <div>
                <label htmlFor="whatsapp-number" className={cockpitLabelClass}>
                  Numéro WhatsApp <span className="text-cockpit-error">*</span>
                </label>
                <input
                  id="whatsapp-number"
                  type="tel"
                  value={whatsappNumber}
                  onChange={(e) => setWhatsappNumber(e.target.value)}
                  placeholder="77 123 45 67"
                  className={cockpitInputClass}
                />
                <p className="mt-1 text-xs text-cockpit-on-surface-variant font-cockpit-body">Vous recevrez vos commandes ici.</p>
              </div>
            )}
          </div>
        )}

        {error && <p className="mt-4 text-sm text-cockpit-error font-cockpit-body">{error}</p>}

        <div className="mt-8 flex items-center justify-between">
          <button
            type="button"
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            disabled={step === 0 || submitting}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-cockpit-on-surface-variant transition-colors hover:text-cockpit-on-surface disabled:invisible font-cockpit-body"
          >
            <ArrowLeft className="h-4 w-4" />
            Retour
          </button>
          <button
            type="button"
            onClick={next}
            disabled={!stepValid || submitting}
            className="inline-flex items-center gap-2 rounded-full bg-cockpit-primary-container px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-cockpit-primary disabled:cursor-not-allowed disabled:opacity-50 font-cockpit-body"
          >
            {submitting ? (
              <><Loader2 className="h-4 w-4 animate-spin" /> Création...</>
            ) : step === STEPS.length - 1 ? (
              <>Créer ma boutique <Check className="h-4 w-4" /></>
            ) : (
              <>Continuer <ArrowRight className="h-4 w-4" /></>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ============================== Page ============================== */

const DevenirVendeurPage = () => {
  const router = useRouter();
  const { isLoading: sessionLoading, isAuthenticated, user, loginWithGoogle } = useSession();
  const { vendor, isLoading: vendorLoading } = useVendor();
  const { plans, isLoading: plansLoading } = usePlans();
  const [authError, setAuthError] = useState<string | null>(null);
  const [choice, setChoice] = useState<{ plan: PlanCode; billing: BillingPeriod } | null>(null);
  const [authenticating, setAuthenticating] = useState(false);
  const signupRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!sessionLoading && !vendorLoading && isAuthenticated && vendor) {
      router.replace('/vendeur');
    }
  }, [sessionLoading, vendorLoading, isAuthenticated, vendor, router]);

  useEffect(() => {
    if (!authenticating || vendor) return;
    if (isAuthenticated && !vendorLoading && !plansLoading) {
      const t = setTimeout(() => setAuthenticating(false), 600);
      return () => clearTimeout(t);
    }
  }, [authenticating, isAuthenticated, vendorLoading, plansLoading, vendor]);

  const handleCredential = async (credential: string) => {
    setAuthError(null);
    setAuthenticating(true);
    try {
      const { needsOnboarding } = await loginWithGoogle(credential);
      if (!needsOnboarding) {
        router.replace('/vendeur');
      }
    } catch (err) {
      setAuthenticating(false);
      setAuthError(extractErrorMessage(err, 'La connexion Google a échoué. Réessayez.'));
    }
  };

  const scrollToSignup = () => {
    signupRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const selectPlanAndScroll = (plan: PlanCode, billing: BillingPeriod) => {
    setChoice({ plan, billing });
    requestAnimationFrame(scrollToSignup);
  };

  const loading = sessionLoading || (isAuthenticated && vendorLoading);
  const chosenPlanName = choice ? plans.find((p) => p.code === choice.plan)?.name ?? choice.plan : '';

  let signupBody: React.ReactNode;
  if (loading || (isAuthenticated && vendor)) {
    signupBody = (
      <div className="flex justify-center py-16">
        <Loader2 className="h-6 w-6 animate-spin text-cockpit-on-surface-variant" />
      </div>
    );
  } else if (!isAuthenticated) {
    signupBody = (
      <div className="mx-auto max-w-4xl">
        <IntroScreen onCredential={handleCredential} error={authError} />
      </div>
    );
  } else if (!choice) {
    signupBody = plansLoading ? (
      <div className="flex justify-center py-16">
        <Loader2 className="h-6 w-6 animate-spin text-cockpit-on-surface-variant" />
      </div>
    ) : (
      <p className="text-center text-sm text-cockpit-on-surface-variant font-cockpit-body">
        Choisissez une formule ci-dessus pour continuer votre inscription.
      </p>
    );
  } else {
    signupBody = (
      <OnboardingWizard
        firstName={user?.first_name ?? ''}
        plan={choice.plan}
        billing={choice.billing}
        planName={chosenPlanName}
        onChangePlan={() => setChoice(null)}
      />
    );
  }

  return (
    <div className="font-cockpit-body bg-cockpit-surface">
      <LandingHeader isAuthenticated={isAuthenticated} onCta={scrollToSignup} />
      <main className="pt-20">
        <HeroSection onCta={scrollToSignup} />
        <TrustBar />
        <PillarsSection />
        <FeaturesSection />
        <HowItWorksSection />
        <PricingSection plans={plans} isLoading={plansLoading} onSelect={selectPlanAndScroll} />
        <TestimonialsSection />
        <FaqSection />
        <FinalCtaSection onCta={scrollToSignup} />

        <section ref={signupRef} className="w-full bg-cockpit-surface-low py-16 lg:py-20 scroll-mt-20">
          <div className="max-w-7xl mx-auto px-6 lg:px-12">{signupBody}</div>
        </section>
      </main>
      <LandingFooter />
      <AnimatePresence>{authenticating && <AuthLoadingScreen key="auth-splash" />}</AnimatePresence>
    </div>
  );
};

export default DevenirVendeurPage;
