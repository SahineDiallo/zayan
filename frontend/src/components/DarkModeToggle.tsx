'use client';

import { useState } from 'react';
import { Moon, Sun } from 'lucide-react';

// Visual-only for now — matches the template's toggle; a real dark theme is a
// separate, bigger feature to build later (no theme tokens for it yet).
const DarkModeToggle = () => {
  const [isDark, setIsDark] = useState(false);

  return (
    <button
      onClick={() => setIsDark((v) => !v)}
      aria-label="Basculer le mode sombre"
      className="fixed bottom-4 left-4 z-30 flex items-center bg-foreground rounded-full p-1 shadow-lg"
    >
      <span className={`flex items-center justify-center w-7 h-7 rounded-full transition-colors ${!isDark ? 'bg-white text-foreground' : 'text-white'}`}>
        <Sun className="w-4 h-4" />
      </span>
      <span className={`flex items-center justify-center w-7 h-7 rounded-full transition-colors ${isDark ? 'bg-white text-foreground' : 'text-white'}`}>
        <Moon className="w-4 h-4" />
      </span>
    </button>
  );
};

export default DarkModeToggle;
