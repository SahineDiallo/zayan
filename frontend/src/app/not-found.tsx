'use client';
import { motion } from 'framer-motion';
import { Home, Search } from 'lucide-react';
import Link from 'next/link';
import { useEffect } from 'react';
import { usePathname } from 'next/navigation'; // Changé de useNavigation à usePathname
import { Button } from '../components/ui/button';

const NotFound = () => {
  const pathname = usePathname(); // Remplacé useNavigation par usePathname

  useEffect(() => {
    console.error("404 Error: User attempted to access non-existent route:", pathname);
  }, [pathname]);

  return (
    <div className="min-h-[70vh] flex items-center justify-center bg-gradient-to-b from-background to-secondary/30 px-4">
      <motion.div
        initial={{ opacity: 0, y: 30 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6 }}
        className="text-center max-w-lg mx-auto"
      >
        <motion.div
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.5, delay: 0.2 }}
          className="relative inline-block mb-8"
        >
          <span className="text-[8rem] md:text-[10rem] font-bold leading-none text-primary/10 select-none">
            404
          </span>
          <motion.div
            animate={{ y: [0, -8, 0] }}
            transition={{ repeat: Infinity, duration: 3, ease: 'easeInOut' }}
            className="absolute inset-0 flex items-center justify-center"
          >
            <Search className="w-16 h-16 text-primary" />
          </motion.div>
        </motion.div>

        <h1 className="text-3xl font-bold text-foreground mb-4">
          Page introuvable
        </h1>

        <p className="text-lg text-muted-foreground mb-10">
          Désolé, la page que vous recherchez n&apos;existe pas ou a été déplacée.
        </p>

        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <Button asChild className="gap-2">
            <Link href="/">
              <Home className="w-4 h-4" />
              Retour à l&apos;accueil
            </Link>
          </Button>
          <Button asChild variant="outline" className="gap-2">
            <Link href="/boutique">
              <Search className="w-4 h-4" />
              Explorer la boutique
            </Link>
          </Button>
        </div>
      </motion.div>
    </div>
  );
};

export default NotFound;