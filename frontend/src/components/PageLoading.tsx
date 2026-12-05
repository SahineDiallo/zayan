import { Loader2 } from 'lucide-react';

/** Écran de chargement d'une page entière : une roue au centre. */
export default function PageLoading() {
  return (
    <div className="min-h-screen flex items-center justify-center">
      <Loader2 className="w-8 h-8 animate-spin text-primary" />
    </div>
  );
}
