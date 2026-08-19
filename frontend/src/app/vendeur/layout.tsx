'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { LayoutDashboard, LogOut, Package, Settings, ShoppingBag } from 'lucide-react';
import PageHeader from '@/src/components/PageHeader';
import { useSession } from '@/src/hooks/useSession';
import { useVendor } from '@/src/hooks/useVendor';

const navItems = [
  { href: '/vendeur', label: 'Aperçu', icon: LayoutDashboard, exact: true },
  { href: '/vendeur/parametres', label: 'Paramètres', icon: Settings, exact: false },
  { href: '/vendeur/produits', label: 'Produits', icon: Package, comingSoon: true },
  { href: '/vendeur/commandes', label: 'Commandes', icon: ShoppingBag, comingSoon: true },
];

const VendeurLayout = ({ children }: { children: React.ReactNode }) => {
  const { isLoading: sessionLoading, isAuthenticated, logout } = useSession();
  const { vendor, isLoading: vendorLoading } = useVendor();
  const pathname = usePathname();
  const router = useRouter();

  const handleLogout = async () => {
    await logout();
    router.push('/');
  };

  if (sessionLoading || (isAuthenticated && vendorLoading)) {
    return (
      <>
        <PageHeader title="Tableau de bord vendeur" />
        <div className="container mx-auto px-4 py-16 text-center text-body">Chargement...</div>
      </>
    );
  }

  if (!isAuthenticated) {
    return (
      <>
        <PageHeader title="Tableau de bord vendeur" />
        <div className="container mx-auto px-4 py-16 max-w-lg text-center">
          <p className="text-foreground mb-6">Vous devez être connecté pour accéder à votre tableau de bord.</p>
          <Link
            href="/connexion"
            className="inline-block bg-primary hover:bg-primary-dark transition-colors text-white text-sm font-semibold px-7 py-2.5 rounded-[5px]"
          >
            Se connecter
          </Link>
        </div>
      </>
    );
  }

  if (!vendor) {
    return (
      <>
        <PageHeader title="Tableau de bord vendeur" />
        <div className="container mx-auto px-4 py-16 max-w-lg text-center">
          <p className="text-foreground mb-6">Vous n&apos;avez pas encore de boutique sur Zayan.</p>
          <Link
            href="/devenir-vendeur"
            className="inline-block bg-primary hover:bg-primary-dark transition-colors text-white text-sm font-semibold px-7 py-2.5 rounded-[5px]"
          >
            Devenir vendeur
          </Link>
          <div className="mt-6">
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-2 text-sm font-medium text-body hover:text-foreground transition-colors"
            >
              <LogOut className="w-4 h-4" />
              Déconnexion
            </button>
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      <PageHeader title={vendor.name} />

      <section className="py-8 md:py-10">
        <div className="container mx-auto px-4 grid grid-cols-1 md:grid-cols-[220px_1fr] gap-8">
          <nav className="flex md:flex-col gap-1 overflow-x-auto md:overflow-visible border-b md:border-b-0 md:border-r border-[#e0e0e0] pb-2 md:pb-0 md:pr-4">
            {navItems.map((item) => {
              const active = item.exact ? pathname === item.href : pathname?.startsWith(item.href);
              const Icon = item.icon;
              if (item.comingSoon) {
                return (
                  <span
                    key={item.href}
                    className="flex items-center gap-2.5 px-3 py-2.5 rounded-[5px] text-sm font-medium text-body/50 whitespace-nowrap cursor-not-allowed"
                    title="Bientôt disponible"
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    {item.label}
                    <span className="text-[10px] font-semibold uppercase bg-[#f0f0f0] text-body/70 px-1.5 py-0.5 rounded">Bientôt</span>
                  </span>
                );
              }
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-2.5 px-3 py-2.5 rounded-[5px] text-sm font-medium whitespace-nowrap transition-colors ${
                    active ? 'bg-primary/10 text-primary' : 'text-body hover:bg-[#f8f8f8] hover:text-foreground'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  {item.label}
                </Link>
              );
            })}
            <button
              type="button"
              onClick={handleLogout}
              className="flex items-center gap-2.5 px-3 py-2.5 rounded-[5px] text-sm font-medium whitespace-nowrap text-body hover:bg-[#f8f8f8] hover:text-foreground transition-colors md:mt-4 md:pt-4 md:border-t md:border-[#e0e0e0]"
            >
              <LogOut className="w-4 h-4 shrink-0" />
              Déconnexion
            </button>
          </nav>

          <div className="min-w-0">{children}</div>
        </div>
      </section>
    </>
  );
};

export default VendeurLayout;
