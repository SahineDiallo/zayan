// Pictogrammes proposés pour la section « Atouts » (spec §4, liste fermée).

import {
  ArrowLeftRight, BadgeCheck, Gift, HandHeart, Heart, Leaf, MessageCircle,
  MessagesSquare, ShieldCheck, Truck, Wallet, Zap, type LucideIcon,
} from 'lucide-react';
import type { FeatureIcon } from '@/src/lib/storefront/types';

export const FEATURE_ICON: Record<FeatureIcon, { icon: LucideIcon; label: string }> = {
  livraison: { icon: Truck, label: 'Livraison' },
  paiement: { icon: Wallet, label: 'Paiement' },
  echange: { icon: ArrowLeftRight, label: 'Échange' },
  conseil: { icon: MessagesSquare, label: 'Conseil' },
  whatsapp: { icon: MessageCircle, label: 'WhatsApp' },
  naturel: { icon: Leaf, label: 'Naturel' },
  fait_main: { icon: HandHeart, label: 'Fait main' },
  cadeau: { icon: Gift, label: 'Cadeau' },
  securite: { icon: ShieldCheck, label: 'Sécurité' },
  rapidite: { icon: Zap, label: 'Rapidité' },
  qualite: { icon: BadgeCheck, label: 'Qualité' },
  coeur: { icon: Heart, label: 'Cœur' },
};
