'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { Link2 } from 'lucide-react';

interface ShareToastProps {
  show: boolean;
  label?: string;
}

const ShareToast = ({ show, label = 'Lien copié !' }: ShareToastProps) => (
  <AnimatePresence>
    {show && (
      <motion.div
        initial={{ opacity: 0, y: 40 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 20 }}
        className="fixed bottom-24 left-1/2 -translate-x-1/2 z-50 bg-foreground text-background
                   px-5 py-3 rounded-full shadow-lg flex items-center gap-3 whitespace-nowrap"
      >
        <Link2 className="w-4 h-4 shrink-0" />
        <span className="text-sm font-medium">{label}</span>
      </motion.div>
    )}
  </AnimatePresence>
);

export default ShareToast;
