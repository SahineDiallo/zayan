'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';

const DEFAULT_STEPS = [
  'Connexion réussie',
  'Préparation de votre espace…',
  'Presque prêt…',
];

interface AuthLoadingScreenProps {
  /** Status lines cycled underneath the mark. */
  steps?: string[];
  /** ms between each step. */
  interval?: number;
}

const ROSE = '#c81cc8';

const AuthLoadingScreen = ({ steps = DEFAULT_STEPS, interval = 1600 }: AuthLoadingScreenProps) => {
  const reduce = useReducedMotion();
  const [i, setI] = useState(0);

  useEffect(() => {
    if (i >= steps.length - 1) return;
    const t = setTimeout(() => setI((v) => Math.min(v + 1, steps.length - 1)), interval);
    return () => clearTimeout(t);
  }, [i, steps.length, interval]);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.3 }}
      className="fixed inset-0 z-[60] flex flex-col items-center justify-center gap-8 bg-background px-6"
      role="status"
      aria-live="polite"
    >
      {/* Mark + orbiting ring */}
      <div className="relative flex h-28 w-28 items-center justify-center">
        {!reduce && (
          <>
            <motion.span
              className="absolute inset-0 rounded-full"
              style={{ border: `2px solid ${ROSE}22`, borderTopColor: ROSE }}
              animate={{ rotate: 360 }}
              transition={{ duration: 1.1, ease: 'linear', repeat: Infinity }}
            />
            <motion.span
              className="absolute inset-2 rounded-full"
              style={{ border: `2px solid ${ROSE}14`, borderBottomColor: `${ROSE}99` }}
              animate={{ rotate: -360 }}
              transition={{ duration: 1.8, ease: 'linear', repeat: Infinity }}
            />
          </>
        )}
        <motion.div
          animate={reduce ? undefined : { scale: [1, 1.06, 1] }}
          transition={{ duration: 2.2, ease: 'easeInOut', repeat: Infinity }}
          className="flex h-16 w-16 items-center justify-center rounded-full bg-white shadow-sm"
        >
          <Image src="/zayan_logo.png" alt="Zayan" width={80} height={22} className="h-4 w-auto object-contain" priority />
        </motion.div>
      </div>

      {/* Cycling status line */}
      <div className="h-6 overflow-hidden text-center">
        <AnimatePresence mode="wait">
          <motion.p
            key={i}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.25 }}
            className="text-sm font-medium text-foreground"
          >
            {steps[i]}
          </motion.p>
        </AnimatePresence>
      </div>

      {/* Indeterminate rose bar */}
      <div className="h-1 w-48 overflow-hidden rounded-full bg-[color:var(--brand-rose)]/12">
        <motion.span
          className="block h-full w-1/3 rounded-full"
          style={{ backgroundColor: ROSE }}
          animate={reduce ? { x: 0 } : { x: ['-120%', '360%'] }}
          transition={{ duration: 1.3, ease: 'easeInOut', repeat: Infinity }}
        />
      </div>
    </motion.div>
  );
};

export default AuthLoadingScreen;
