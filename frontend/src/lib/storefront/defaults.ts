// Réglages du site par défaut, quand l'accueil n'a pas pu être lu
// (même menu que storefront/document.py:default_site).

import type { ResolvedPage } from './types';

export const defaultResolvedSite: ResolvedPage['site'] = {
  announcement: { enabled: false, text: '', link: null },
  menu: [
    { label: 'Accueil', link: { kind: 'page', value: '/' } },
    { label: 'Boutique', link: { kind: 'page', value: '/boutique' } },
    { label: 'À propos', link: { kind: 'page', value: '/a-propos' } },
    { label: 'Contact', link: { kind: 'page', value: '/contact' } },
  ],
  footer: { text: '', instagram: '', tiktok: '', facebook: '' },
};
