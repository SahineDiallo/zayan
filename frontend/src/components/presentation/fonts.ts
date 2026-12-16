// Polices de la présentation seulement, partagées par l'accueil et les pages
// de module : Tenor Sans pour les titres (choix de Momar le 2026-12-16 : libre,
// proche de « Fashion Fetish », dont la licence ne couvre que l'usage
// personnel ; une seule graisse, 400), Instrument Sans pour les textes. Jeu
// latin, qui couvre le français (é, à, ç, œ).
import { Instrument_Sans, Tenor_Sans } from 'next/font/google';

export const display = Tenor_Sans({ subsets: ['latin'], display: 'swap', weight: '400', variable: '--font-tenor-sans' });
export const text = Instrument_Sans({ subsets: ['latin'], display: 'swap' });
