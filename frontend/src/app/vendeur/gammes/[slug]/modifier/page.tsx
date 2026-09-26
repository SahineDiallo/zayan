'use client';

import { useParams } from 'next/navigation';
import { useVendor } from '@/src/hooks/useVendor';
import { useVendorGammes } from '@/src/hooks/useGammes';
import NoSectionAccess from '@/src/components/vendeur/NoSectionAccess';
import GammeForm from '@/src/components/vendeur/GammeForm';
import { Skeleton } from '@/src/components/ui/skeleton';

const ModifierGammePage = () => {
  const { vendor } = useVendor();
  const { gammes, isLoading } = useVendorGammes();
  const params = useParams();
  const slug = String(params.slug);

  if (!vendor) return null;
  if (!vendor.my_permissions?.products) return <NoSectionAccess />;
  if (isLoading) return <Skeleton className="h-96 w-full max-w-2xl" />;

  const gamme = gammes.find((g) => g.slug === slug);
  if (!gamme) return <p className="font-cockpit-body text-sm text-cockpit-on-surface-variant">Gamme introuvable.</p>;

  return <GammeForm existing={gamme} />;
};

export default ModifierGammePage;
