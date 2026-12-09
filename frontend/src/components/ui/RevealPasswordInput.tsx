'use client';

import * as React from 'react';
import { Eye, EyeOff } from 'lucide-react';

type Props = Omit<React.ComponentProps<'input'>, 'type'> & {
  /** Classes du conteneur (marges...), l'input garde `className`. */
  wrapperClassName?: string;
};

/**
 * Champ mot de passe avec un bouton œil pour afficher ou masquer ce qui est
 * tapé. Même comportement que le formulaire de connexion principal.
 */
const RevealPasswordInput = React.forwardRef<HTMLInputElement, Props>(
  ({ className = '', wrapperClassName = '', ...props }, ref) => {
    const [visible, setVisible] = React.useState(false);
    return (
      <div className={`relative ${wrapperClassName}`}>
        <input ref={ref} type={visible ? 'text' : 'password'} className={`${className} pr-11`} {...props} />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
          aria-pressed={visible}
          className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-cockpit-on-surface-variant hover:text-cockpit-on-surface"
        >
          {visible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
        </button>
      </div>
    );
  },
);
RevealPasswordInput.displayName = 'RevealPasswordInput';

export default RevealPasswordInput;
