'use client';

import { useVendor } from '@/src/hooks/useVendor';
import { useVendorStaff } from '@/src/hooks/useVendorStaff';
import VendorTeamManager from '@/src/components/vendeur/VendorTeamManager';
import NoSectionAccess from '@/src/components/vendeur/NoSectionAccess';
import { Skeleton } from '@/src/components/ui/skeleton';

const VendeurEquipePage = () => {
  const { vendor } = useVendor();
  const { staff, isLoading, refresh } = useVendorStaff();

  if (!vendor) return null;
  if (!vendor.my_permissions?.is_owner) return <NoSectionAccess />;

  return (
    <div className="font-cockpit-body">
      <div className="flex items-center justify-between gap-4 mb-6">
        <h1 className="font-cockpit-display text-2xl font-bold text-cockpit-on-surface">Équipe</h1>
      </div>

      <p className="text-sm text-cockpit-on-surface-variant mb-6">
        Ajoutez des personnes pour gérer votre boutique avec vous. Un employé suspendu garde son compte mais n&apos;a
        plus accès à la boutique ; il ne prend pas de place.
      </p>

      <div className="border border-cockpit-outline-variant/40 rounded-xl p-5">
        {isLoading ? (
          <div className="space-y-4">
            {Array.from({ length: 2 }).map((_, i) => (
              <div key={i} className="flex items-center justify-between gap-3">
                <div className="space-y-1.5">
                  <Skeleton className="h-3.5 w-32" />
                  <Skeleton className="h-3 w-24" />
                </div>
                <Skeleton className="h-6 w-20 rounded-full" />
              </div>
            ))}
          </div>
        ) : (
          <VendorTeamManager vendorId={vendor.id} staff={staff} onChange={refresh} />
        )}
      </div>
    </div>
  );
};

export default VendeurEquipePage;
