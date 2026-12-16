// src/lib/presentationModules.ts
//
// Les modules de Zayan, tels que la présentation les montre : une carte dans
// la grille de l'accueil (Pillars) et une page chacun
// (app/presentation/fonctionnalites/[module]). Les textes ne décrivent que ce
// que le code fait aujourd'hui ; `rows` reprend les libellés du comparatif des
// offres (vendors/plans.py, plan_comparison) pour le tableau « Dans quelles
// offres ».

import type { StaticImageData } from 'next/image';
import type { LucideIcon } from 'lucide-react';
import {
  FileText, Globe, MessageCircle, PackageCheck, Receipt, Smartphone, Store, Truck, Users, Wallet,
} from 'lucide-react';
import dashboard from '@/public/presentation/tableau-de-bord.png';
import pos from '@/public/presentation/caisse.png';
import shopSite from '@/public/presentation/mon-site.png';
import { MARKETPLACE_PUBLIC } from '@/src/lib/shopUrl';

export type PresentationModule = {
  slug: string;
  icon: LucideIcon;
  /** Titre de la carte et du lien. */
  name: string;
  /** La ligne de la carte. */
  summary: string;
  /** Titre (h1) de la page du module. */
  title: string;
  intro: string;
  /** Titre de l'onglet, suivi de « | Zayan ». */
  metaTitle: string;
  /** Description pour les moteurs de recherche (70 à 170 signes). */
  description: string;
  points: { title: string; text: string }[];
  /** Lignes du comparatif des offres ; vide : le module est dans toutes les offres. */
  rows: string[];
  shot?: { image: StaticImageData; alt: string; phone?: boolean };
  /** À la place d'une capture : la conversation d'exemple avec l'assistant. */
  chat?: boolean;
};

const ALL_MODULES: PresentationModule[] = [
  {
    slug: 'site',
    icon: Globe,
    name: 'Site de boutique',
    summary: 'Votre boutique en ligne, à votre nom, sur cinq thèmes.',
    title: 'Un site de boutique à votre nom',
    intro: 'Votre site a sa propre adresse, par exemple atelier-nafi.zayan-sn.com. Vos clients y voient vos produits, commandent et paient avec Wave.',
    metaTitle: 'Site de boutique en ligne au Sénégal',
    description: 'Créez le site de votre boutique de beauté, de mode ou de bijoux : votre adresse, cinq thèmes, vos produits et le paiement avec Wave.',
    points: [
      { title: 'Cinq thèmes', text: 'Karité, Bissap, Saloum, Teranga et Thiouraye : pour la beauté, la mode, les bijoux, le parfum et toutes les autres boutiques. Pendant l’essai, vous avez les cinq.' },
      { title: 'Vos produits, vos photos', text: 'Ajoutez un produit depuis votre téléphone : photos, prix et variantes.' },
      { title: 'Bannières et témoignages', text: 'Annoncez vos nouveautés, mettez des produits en avant et publiez les mots de vos clients.' },
    ],
    rows: ['Site de boutique', 'Paiement des clients', 'Bannières', 'Produits mis en avant', 'Témoignages'],
    shot: { image: shopSite, alt: 'Éditeur Mon site d’une boutique de démonstration : les sections de la page d’accueil et leur aperçu' },
  },
  {
    slug: 'caisse',
    icon: Wallet,
    name: 'Caisse',
    summary: 'Encaissez en boutique depuis votre téléphone, en espèces ou par Wave.',
    title: 'Une caisse dans votre téléphone',
    intro: 'Choisissez les articles, encaissez en espèces ou par Wave. La vente sort du stock et rejoint vos commandes en ligne.',
    metaTitle: 'Caisse sur téléphone pour boutique',
    description: 'La caisse Zayan tient dans votre téléphone : douchette, remise, monnaie à rendre et reçu. Vos ventes en boutique rejoignent vos commandes en ligne.',
    points: [
      { title: 'Douchette ou recherche', text: 'Scannez le code-barres avec une douchette, ou cherchez l’article par son nom.' },
      { title: 'Monnaie à rendre', text: 'Saisissez la somme reçue : la caisse calcule ce qu’il faut rendre.' },
      { title: 'Remise et reçu', text: 'Accordez une remise en FCFA, puis imprimez le reçu.' },
      { title: 'Ventes exportables', text: 'Retrouvez chaque vente et exportez la liste en CSV ou Excel.' },
    ],
    rows: ['Caisse', 'Export CSV'],
    shot: { image: pos, alt: 'Caisse d’une boutique de démonstration sur téléphone', phone: true },
  },
  {
    slug: 'stock',
    icon: PackageCheck,
    name: 'Stock',
    summary: 'Des quantités à jour à chaque vente, et une alerte avant la rupture.',
    title: 'Votre stock, à jour à chaque vente',
    intro: 'Chaque vente, en boutique ou en ligne, retire les articles du stock. Vous savez ce qu’il reste, et où le trouver.',
    metaTitle: 'Gestion de stock pour boutique',
    description: 'Suivez le stock de votre boutique avec Zayan : quantités à jour à chaque vente, variantes, emplacements de rangement et alerte de stock bas.',
    points: [
      { title: 'Variantes', text: 'Tailles, couleurs ou contenances : chaque variante a son propre stock.' },
      { title: 'Emplacements', text: 'Étagère, rangée, réserve : notez où se trouve chaque article.' },
      { title: 'Alerte de stock bas', text: 'Quand un article passe sous 5 pièces, vous recevez une notification et un message WhatsApp.' },
      { title: 'Import depuis Excel', text: 'Ajoutez tous vos produits d’un coup depuis un fichier Excel ou CSV.' },
    ],
    rows: ['Produits', 'Emplacements de stock', 'Alertes de stock bas'],
  },
  {
    slug: 'commandes',
    icon: Truck,
    name: 'Commandes et livraison',
    summary: 'Les commandes de votre site, avec vos frais de livraison.',
    title: 'Toutes vos commandes au même endroit',
    intro: 'Les commandes de votre site arrivent dans votre espace. Vous les suivez jusqu’à la livraison.',
    metaTitle: 'Commandes et livraison pour boutique en ligne',
    description: 'Recevez les commandes de votre site au même endroit, avec vos frais de livraison par zone et le paiement avec Wave.',
    points: [
      { title: 'Frais par zone', text: 'Fixez vos frais de livraison pour chaque quartier ou chaque ville.' },
      { title: 'Wave ou à la livraison', text: 'Vos clients paient avec Wave en ligne, ou à la livraison selon votre offre.' },
      { title: 'Une notification à chaque commande', text: 'Nouvelle commande, annulation ou réclamation : votre téléphone vous prévient.' },
      { title: 'Étape par étape', text: 'Faites avancer chaque commande d’une étape à l’autre, jusqu’à la livraison.' },
    ],
    rows: ['Paiement des clients'],
    shot: { image: dashboard, alt: 'Tableau de bord d’une boutique de démonstration : ventes de la semaine, commandes et stock' },
  },
  {
    slug: 'clients-factures',
    icon: FileText,
    name: 'Clients, factures et devis',
    summary: 'Votre fichier clients, vos factures et vos devis en PDF.',
    title: 'Vos clients, vos factures et vos devis',
    intro: 'Gardez la liste de vos clients et préparez vos documents sans quitter Zayan.',
    metaTitle: 'Facturation et fichier clients pour boutique',
    description: 'Tenez le fichier de vos clients et faites vos factures, devis, proformas et avoirs avec Zayan, en PDF, depuis votre téléphone ou votre ordinateur.',
    points: [
      { title: 'Fichier clients', text: 'Retrouvez chaque client et ses coordonnées. Importez votre liste depuis un fichier Excel ou CSV.' },
      { title: 'Devis et proformas', text: 'Envoyez un devis ou une proforma avant la commande.' },
      { title: 'Factures et avoirs', text: 'Faites la facture, et l’avoir si un article revient.' },
      { title: 'En PDF', text: 'Téléchargez chaque document en PDF, prêt à envoyer.' },
    ],
    rows: ['Clients, factures et devis'],
  },
  {
    slug: 'depenses',
    icon: Receipt,
    name: 'Dépenses',
    summary: 'Loyer, transport, marchandise : notez ce qui sort, par catégorie.',
    title: 'Notez vos dépenses, une fois ou chaque mois',
    intro: 'Loyer, salaires, transport, marchandise : chaque dépense a sa catégorie, et vous voyez où part l’argent.',
    metaTitle: 'Suivi des dépenses pour boutique',
    description: 'Notez les dépenses de votre boutique avec Zayan : loyer, salaires, transport ou marchandise, par catégorie, une seule fois ou chaque mois.',
    points: [
      { title: 'Par catégorie', text: 'Classez chaque dépense pour voir où part l’argent.' },
      { title: 'Ponctuelles ou récurrentes', text: 'Notez une réparation une fois. Le loyer, vous le saisissez une seule fois et Zayan le reporte chaque mois.' },
      { title: 'Accès au choix', text: 'Confiez la saisie des dépenses à une employée, ou gardez-la pour vous.' },
    ],
    rows: ['Dépenses et bénéfice'],
  },
  {
    slug: 'equipe',
    icon: Users,
    name: 'Équipe',
    summary: 'Un compte par employé, avec les seuls accès dont il a besoin.',
    title: 'Un compte pour chaque employé',
    intro: 'Vos employés se connectent avec leur propre compte. Vous choisissez ce que chacun peut voir et faire.',
    metaTitle: 'Comptes employés et accès pour boutique',
    description: 'Donnez un compte à chaque employé de votre boutique avec Zayan et choisissez ses accès : caisse, commandes, produits et stock, dépenses, réglages.',
    points: [
      { title: 'Accès au choix', text: 'Caisse, commandes, produits et stock, dépenses, réglages : vous cochez ce qu’il faut.' },
      { title: 'Leur propre connexion', text: 'Vos employés entrent par leur page de connexion, sans votre mot de passe.' },
      { title: 'Vous gardez la main', text: 'Ajoutez un employé, changez ses accès ou retirez-le quand vous voulez.' },
    ],
    rows: ['Équipe'],
  },
  {
    slug: 'assistant-whatsapp',
    icon: MessageCircle,
    name: 'Assistant WhatsApp',
    summary: 'Demandez votre stock ou enregistrez une vente par un message.',
    title: 'Gérez votre boutique depuis WhatsApp',
    intro: 'Écrivez à l’assistant Zayan : il répond avec les chiffres de votre boutique et prépare ce que vous lui demandez.',
    metaTitle: 'Assistant WhatsApp pour gérer sa boutique',
    description: 'Avec l’assistant WhatsApp de Zayan, demandez votre stock, vos ventes du jour ou vos commandes à livrer, et enregistrez une vente en un message.',
    points: [
      { title: 'Vos chiffres en un message', text: 'Demandez votre stock, vos ventes du jour ou les commandes à livrer.' },
      { title: 'Une vente en une phrase', text: 'Enregistrez une vente ou ajoutez un produit en l’écrivant.' },
      { title: 'Rien sans votre oui', text: 'L’assistant vous montre ce qu’il va faire et attend votre confirmation.' },
      { title: 'Le wolof compris', text: 'Écrivez en français ou en wolof : il comprend, et vous répond en français.' },
    ],
    rows: ['Assistant WhatsApp'],
    chat: true,
  },
  {
    slug: 'marketplace',
    icon: Store,
    name: 'Marketplace Zayan',
    summary: 'Vos produits aussi sur la marketplace, à côté des autres boutiques.',
    title: 'Vendez aussi sur la marketplace Zayan',
    intro: 'La marketplace Zayan réunit les boutiques de beauté, de mode et de bijoux. Vos produits y paraissent à côté des leurs.',
    metaTitle: 'Vendre sur la marketplace Zayan',
    description: 'Vendez sur la marketplace Zayan, qui réunit les boutiques de beauté, de mode et de bijoux du Sénégal, sans saisir vos produits une deuxième fois.',
    points: [
      { title: 'Rien à saisir deux fois', text: 'Les produits de votre site paraissent sur la marketplace.' },
      { title: 'Les commandes au même endroit', text: 'Une commande passée sur la marketplace arrive avec celles de votre site.' },
      { title: 'Une commission selon l’offre', text: 'Le tableau ci-dessous donne la commission de chaque offre.' },
    ],
    rows: ['Marketplace Zayan', 'Commission'],
  },
  {
    slug: 'application',
    icon: Smartphone,
    name: 'Application et notifications',
    summary: 'Zayan sur votre téléphone, avec une notification à chaque commande.',
    title: 'Zayan sur votre téléphone',
    intro: 'Installez Zayan sur l’écran d’accueil de votre téléphone depuis le navigateur, sans passer par un magasin d’applications.',
    metaTitle: 'Application de gestion de boutique sur téléphone',
    description: 'Installez Zayan sur votre téléphone depuis le navigateur et recevez une notification à chaque commande, annulation ou réclamation de vos clients.',
    points: [
      { title: 'Une icône sur l’écran d’accueil', text: 'Ouvrez votre espace d’un geste, comme une application.' },
      { title: 'Des notifications', text: 'Une nouvelle commande vous arrive en notification, même application fermée.' },
      { title: 'Un son', text: 'Quand votre espace est ouvert, une nouvelle commande fait sonner le téléphone.' },
    ],
    rows: [],
  },
];

/** Les modules présentés. Celui de la marketplace attend qu'elle soit publique (MARKETPLACE_PUBLIC). */
export const MODULES = MARKETPLACE_PUBLIC ? ALL_MODULES : ALL_MODULES.filter((item) => item.slug !== 'marketplace');

export function findModule(slug: string): PresentationModule | undefined {
  return MODULES.find((item) => item.slug === slug);
}
