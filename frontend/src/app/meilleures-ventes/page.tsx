'use client';
import { Button } from '@/src/components/ui/button';
import { motion } from 'framer-motion';
import { TrendingUp, ArrowLeft } from 'lucide-react';
import Link from 'next/link';
const BestSellers = () => {
  return (
    <div>
      <div className="min-h-[70vh] flex items-center justify-center bg-linear-to-b from-background to-secondary/30 px-4">
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="text-center max-w-md mx-auto"
        >
          <motion.div
            animate={{ scale: [1, 1.15, 1] }}
            transition={{ repeat: Infinity, duration: 2.5, ease: 'easeInOut' }}
            className="inline-flex items-center justify-center w-20 h-20 rounded-full bg-primary/10 mb-8"
          >
            <TrendingUp className="w-10 h-10 text-primary" />
          </motion.div>
          <h1 className="text-3xl font-bold text-foreground mb-4">
            Meilleures Ventes
          </h1>
          <p className="text-lg text-muted-foreground mb-2">
            Cette fonctionnalité sera bientôt disponible.
          </p>
          <p className="text-sm text-muted-foreground/70 mb-10">
            Nous préparons une sélection de nos produits les plus populaires et les mieux notés. Restez à l&apos;écoute !
          </p>
          <Button asChild variant="outline" className="gap-2">
            <Link href="/boutique">
              <ArrowLeft className="w-4 h-4" />
              Retour à la boutique
            </Link>
          </Button>
        </motion.div>
      </div>
    </div>
  );
};

export default BestSellers;
