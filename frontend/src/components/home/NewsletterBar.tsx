'use client';

import { Mail } from 'lucide-react';

const NewsletterBar = () => {
  return (
    <section className="bg-primary text-white">
      <div className="container mx-auto px-4 py-8 flex flex-col md:flex-row items-center justify-between gap-6">
        <div className="flex items-center gap-4 text-center md:text-left">
          <Mail className="w-9 h-9 shrink-0 hidden sm:block" strokeWidth={1.5} />
          <div>
            <h2 className="text-xl md:text-2xl font-bold">Abonnez-vous à notre newsletter et obtenez 10% de réduction sur votre première commande</h2>
            <p className="text-sm text-white/80 mt-1">Recevez nos actualités boutique et nos offres spéciales par e-mail.</p>
          </div>
        </div>
        <form
          onSubmit={(e) => e.preventDefault()}
          className="flex w-full md:w-auto max-w-md"
        >
          <input
            type="email"
            required
            placeholder="Votre adresse e-mail"
            className="flex-1 md:w-72 px-4 py-3 text-sm text-foreground outline-none rounded-l-md"
          />
          <button type="submit" className="bg-foreground hover:bg-black transition-colors text-white text-sm font-semibold px-6 py-3 rounded-r-md whitespace-nowrap">
            S&apos;abonner
          </button>
        </form>
      </div>
    </section>
  );
};

export default NewsletterBar;
