'use client';

import { useVendor } from '@/src/hooks/useVendor';
import NoSectionAccess from '@/src/components/vendeur/NoSectionAccess';
import GammeForm from '@/src/components/vendeur/GammeForm';

const NouvelleGammePage = () => {
  const { vendor } = useVendor();
  if (!vendor) return null;
  if (!vendor.my_permissions?.products) return <NoSectionAccess />;
  return <GammeForm />;
};

export default NouvelleGammePage;
