// Polices de la présentation seulement (choix de Momar le 2026-12-16), partagées
// par l'accueil et les pages de module : Instrument Serif pour les titres (une
// seule graisse, 400), Instrument Sans pour les textes. Jeu latin, qui couvre
// le français (é, à, ç, œ).

import { Instrument_Sans, Instrument_Serif } from 'next/font/google';

export const display = Instrument_Serif({ subsets: ['latin'], display: 'swap', weight: '400', variable: '--font-instrument-serif' });

export const text = Instrument_Sans({ subsets: ['latin'], display: 'swap' });
