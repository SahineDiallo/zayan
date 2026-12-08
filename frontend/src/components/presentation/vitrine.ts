// La « vitrine » de l'accueil (choix de Momar le 2026-12-08) : des panneaux
// détachés des bords de l'écran, aux grands coins arrondis, avec une trame de
// points sur les panneaux foncés. Distincte du dessin de l'inscription
// /devenir-vendeur (vague et spirale), qui n'apparaît plus ici.

/** Panneau détaché des bords, aux grands coins arrondis. */
export const VITRINE = 'mx-3 rounded-[2rem] sm:mx-4 lg:rounded-[2.5rem]';

/** Prune en dégradé, trame de points (haut de page, dernier appel). */
export const PRUNE_DOTS =
  'text-white [background-image:radial-gradient(rgba(255,255,255,0.14)_1.3px,transparent_1.5px),linear-gradient(160deg,#9B0762_0%,#74054a_60%,#4b0230_100%)] [background-size:20px_20px,auto]';

/** Nuit, trame de points plus discrète et halo prune (assistant). */
export const NIGHT_DOTS =
  'bg-zayan-night text-white [background-image:radial-gradient(rgba(255,255,255,0.08)_1.3px,transparent_1.5px),radial-gradient(56rem_36rem_at_88%_18%,rgba(155,7,98,0.55),transparent)] [background-size:20px_20px,auto]';
