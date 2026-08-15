'use client';
import { useState } from 'react';
import { motion } from 'framer-motion';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';

const NewsletterSection = () => {
  const [email, setEmail] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) return;

    setIsLoading(true);
    // Simulate API call
    await new Promise((resolve) => setTimeout(resolve, 1000));
    setIsLoading(false);
    setEmail('');
    // toast.success('Bienvenue ! Vous recevrez bientôt votre code de réduction.');
  };

  return (
    <section className="py-16 md:py-24">
      <div className="container mx-auto px-4">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          className="max-w-2xl mx-auto text-center"
        >
          <h2 className="mb-4 md:text-4xl lg:text-5xl font-medium">
            Inscrivez-vous & Obtenez 20% de Réduction
          </h2>
          <p className="text-body mb-8">
            Rejoignez notre communauté pour recevoir des offres exclusives, 
            des conseils beauté et les dernières nouveautés en avant-première.
          </p>

          <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-3 max-w-md mx-auto">
            <Input
              type="email"
              placeholder="Votre adresse e-mail"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="flex-1 h-14 rounded-sm px-6 bg-[#F2ECE0] border-0 focus-visible:ring-primary"
              required
            />
            <Button
              type="submit"
              disabled={isLoading}
              className="h-14 px-8 rounded-sm btn-primary inline-flex uppercase items-center gap-2 text-lg font-medium border border-foreground py-3  hover:bg-foreground hover:text-background transition-all duration-300"
            >
              {isLoading ? 'Inscription...' : "S'inscrire"}
            </Button>
          </form>

          <p className="text-xs text-muted-foreground mt-4">
            En vous inscrivant, vous acceptez notre politique de confidentialité 
            et recevrez nos communications marketing.
          </p>
        </motion.div>
      </div>
    </section>
  );
};

export default NewsletterSection;
