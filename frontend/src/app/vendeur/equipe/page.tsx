'use client';

import { useVendor } from '@/src/hooks/useVendor';
import { useVendorStaff } from '@/src/hooks/useVendorStaff';
import VendorTeamManager from '@/src/components/vendeur/VendorTeamManager';
import NoSectionAccess from '@/src/components/vendeur/NoSectionAccess';

const VendeurEquipePage = () => {
  const { vendor } = useVendor();
  const { staff, refresh } = useVendorStaff();

  if (!vendor) return null;
  if (!vendor.my_permissions?.is_owner) return <NoSectionAccess />;

  return (
    <div>
      <div className="flex items-center justify-between gap-4 mb-6">
        <h2 className="text-lg font-bold text-foreground">Équipe</h2>
      </div>

      <p className="text-sm text-body mb-6">
        Ajoutez des personnes pour gérer votre boutique avec vous — jusqu&apos;à 3 membres au total.
      </p>

      <div className="border border-[#e0e0e0] rounded-[5px] p-5">
        <VendorTeamManager vendorId={vendor.id} staff={staff} onChange={refresh} />
      </div>
    </div>
  );
};

export default VendeurEquipePage;
