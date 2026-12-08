// Police des titres de la présentation seulement (choix de Momar le 2026-12-08),
// partagée par l'accueil et les pages de module. Une seule graisse (700, celle
// des titres) et le jeu latin, qui couvre le français (é, à, ç, œ) : un
// fichier d'environ 25 Ko au lieu de 108.

import { Bricolage_Grotesque } from 'next/font/google';

export const display = Bricolage_Grotesque({ subsets: ['latin'], display: 'swap', weight: '700', variable: '--font-bricolage' });
