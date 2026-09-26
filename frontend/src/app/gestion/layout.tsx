'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { AnimatePresence } from 'framer-motion';
import { BarChart3, BellRing, FolderTree, ReceiptText, ShoppingBag, Store, Truck, Users, ShieldAlert } from 'lucide-react';
import PageHeader from '@/src/components/PageHeader';
import { useSession } from '@/src/hooks/useSession';
import { Skeleton } from '@/src/components/ui/skeleton';
import CategoriesManager from '@/src/components/gestion/CategoriesManager';

const nav = [
  { href: '/gestion', label: 'Revenus', icon: BarChart3, exact: true },
  { href: '/gestion/commandes', label: 'Commandes', icon: ShoppingBag, exact: false },
  { href: '/gestion/vendeurs', label: 'Vendeurs', icon: Store, exact: false },
  { href: '/gestion/livraisons', label: 'Livraisons', icon: Truck, exact: false },
  { href: '/gestion/livreurs', label: 'Livreurs', icon: Users, exact: false },
  { href: '/gestion/litiges', label: 'Litiges', icon: ShieldAlert, exact: false },
  { href: '/gestion/relances', label: 'Relances', icon: BellRing, exact: false },
  { href: '/gestion/paiements', label: 'Paiements', icon: ReceiptText, exact: false },
];

const AdminLayout = ({ children }: { children: React.ReactNode }) => {
  const { user, isLoading } = useSession();
  const pathname = usePathname();
  const [categoriesOpen, setCategoriesOpen] = useState(false);

  if (isLoading) {
    return (
      <div className="min-h-screen">
        <PageHeader title="Administration" />
        <div className="site-container px-4 py-10">
          <Skeleton className="h-8 w-48 mb-4" />
          <Skeleton className="h-64 w-full" />
        </div>
      </div>
    );
  }

  const isAdmin = user?.is_staff || user?.role === 'ADMIN';
  if (!isAdmin) {
    return (
      <div className="min-h-screen">
        <PageHeader title="Administration" />
        <div className="container mx-auto px-4 py-16 text-center text-body">
          Accès réservé à l&apos;équipe Zayan.
        </div>
      </div>
    );
  }

  const navItemCls = (active: boolean) =>
    `flex items-center gap-2.5 px-3 py-2.5 rounded-[5px] text-sm font-medium whitespace-nowrap transition-colors ${
      active ? 'bg-rose-brand/10 text-rose-brand' : 'text-body hover:bg-[#f8f8f8] hover:text-foreground'
    }`;

  return (
    <div className="min-h-screen">
      <PageHeader title="Administration" />
      <section className="py-8 md:py-10">
        <div className="site-container px-4 grid grid-cols-1 md:grid-cols-[200px_1fr] gap-8">
          <nav className="flex md:flex-col gap-1 overflow-x-auto border-b md:border-b-0 md:border-r border-[#e0e0e0] pb-2 md:pb-0 md:pr-4">
            {nav.map((item) => {
              const active = item.exact ? pathname === item.href : pathname?.startsWith(item.href);
              const Icon = item.icon;
              return (
                <Link key={item.href} href={item.href} className={navItemCls(Boolean(active))}>
                  <Icon className="w-4 h-4 shrink-0" />
                  {item.label}
                </Link>
              );
            })}
            <button type="button" onClick={() => setCategoriesOpen(true)} className={navItemCls(false)}>
              <FolderTree className="w-4 h-4 shrink-0" />
              Catégories
            </button>
          </nav>
          <div className="min-w-0">{children}</div>
        </div>
      </section>

      <AnimatePresence>
        {categoriesOpen && <CategoriesManager onClose={() => setCategoriesOpen(false)} />}
      </AnimatePresence>
    </div>
  );
};

export default AdminLayout;
