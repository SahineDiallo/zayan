'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { LogOut } from 'lucide-react';
import { useSession } from '@/src/hooks/useSession';
import PageLoading from '@/src/components/PageLoading';

export default function DriverLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { isLoading, isAuthenticated, logout } = useSession();

  useEffect(() => {
    if (!isLoading && !isAuthenticated) router.replace('/connexion-employe');
  }, [isLoading, isAuthenticated, router]);

  if (isLoading || !isAuthenticated) return <PageLoading />;
  return (
    <div className="min-h-screen bg-gray-50">
      <header className="sticky top-0 z-10 flex items-center justify-between border-b border-black/10 bg-white px-4 py-3">
        <Link href="/livreur" className="font-semibold text-gray-900">Espace livreur</Link>
        <Link href="/livreur/releve" className="flex min-h-11 items-center text-sm text-gray-600 hover:text-gray-900">
          Mon relevé
        </Link>
        <button
          type="button"
          onClick={() => logout().then(() => router.replace('/connexion-employe'))}
          className="flex min-h-11 items-center gap-1.5 text-sm text-gray-600 hover:text-gray-900"
        >
          <LogOut className="h-4 w-4" aria-hidden />
          Se déconnecter
        </button>
      </header>
      <main className="mx-auto max-w-xl px-4 py-5">{children}</main>
    </div>
  );
}
