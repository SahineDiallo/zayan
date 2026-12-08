// Haut de la page de présentation : ce qu'est Zayan et pour qui, puis la preuve
// tout de suite (LiveDemo : la visiteuse tape le nom de sa boutique et voit son site).
// Composant serveur : titre et sous-titre sont dans le HTML, même sans JavaScript.

import LiveDemo from '@/src/components/presentation/LiveDemo';

export default function Hero() {
  return (
    <section data-section="hero" className="relative isolate overflow-hidden bg-white">
      <LiveDemo>
        <h1 className="text-balance text-[2.25rem] font-extrabold leading-[1.06] tracking-[-0.03em] text-neutral-950 sm:text-[2.875rem] xl:text-[3.25rem]">
          Zayan, le logiciel des boutiques de beauté, de mode et de bijoux.
        </h1>
        <p className="mt-5 max-w-xl text-lg leading-relaxed text-neutral-600 md:text-xl">
          Votre site, votre caisse, votre stock et vos commandes au même endroit, sur votre téléphone.
        </p>
      </LiveDemo>
    </section>
  );
}
