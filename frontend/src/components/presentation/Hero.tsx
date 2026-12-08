// Haut de la page de présentation : la promesse, puis la preuve tout de suite
// (LiveDemo : la visiteuse tape le nom de sa boutique et voit son site).
// Composant serveur : titre et sous-titre sont dans le HTML, même sans JavaScript.

import LiveDemo from '@/src/components/presentation/LiveDemo';

export default function Hero() {
  return (
    <section data-section="hero" className="relative isolate overflow-hidden bg-white">
      <LiveDemo>
        <h1 className="text-balance text-[2.5rem] font-extrabold leading-[1.04] tracking-[-0.035em] text-neutral-950 sm:text-[3.25rem] xl:text-[3.75rem]">
          Tapez le nom de votre boutique. Voici votre site.
        </h1>
        <p className="mt-5 max-w-xl text-lg leading-relaxed text-neutral-600 md:text-xl">
          Site, caisse, stock et commandes au même endroit, pour les boutiques de beauté, de mode et de bijoux au
          Sénégal.
        </p>
      </LiveDemo>
    </section>
  );
}
