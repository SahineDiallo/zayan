'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Lock } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/src/components/ui/dialog';
import { CockpitButton } from '@/src/components/cockpit/Button';
import { useVendor } from '@/src/hooks/useVendor';
import { PLAN_LIMIT_EVENT, type PlanLimitBody } from '@/src/lib/planLimits';
import { formatFcfa } from '@/src/lib/shopSite';
import { vendorHref } from '@/src/lib/shopUrl';

/**
 * Message de montée unique de l'espace : il s'ouvre sur toute réponse 403
 * plan_limit (apiClient) et sur les boutons que l'espace sait bloqués
 * (usePlanGate). La propriétaire peut choisir l'offre ; un employé est
 * renvoyé vers elle.
 */
const PlanUpgradePrompt = () => {
  const { vendor } = useVendor();
  const [body, setBody] = useState<PlanLimitBody | null>(null);

  useEffect(() => {
    const onLimit = (event: Event) => setBody((event as CustomEvent<PlanLimitBody>).detail);
    window.addEventListener(PLAN_LIMIT_EVENT, onLimit);
    return () => window.removeEventListener(PLAN_LIMIT_EVENT, onLimit);
  }, []);

  const isOwner = Boolean(vendor?.my_permissions?.is_owner);
  const planName = body?.required_plan_name;
  const close = () => setBody(null);

  return (
    <Dialog open={body !== null} onOpenChange={(open) => !open && close()}>
      <DialogContent className="w-[calc(100%-2rem)] max-w-md rounded-2xl bg-cockpit-surface-lowest font-cockpit-body">
        {body && (
          <>
            <div className="flex items-start gap-3 pr-6">
              <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-cockpit-primary-fixed/60">
                <Lock className="h-4 w-4 text-cockpit-primary-container" aria-hidden />
              </span>
              <div className="min-w-0">
                <DialogTitle className="font-cockpit-display text-lg font-bold text-cockpit-on-surface">
                  {planName ? `Passer à ${planName}` : 'Limite de votre offre'}
                </DialogTitle>
                <DialogDescription className="mt-1 text-sm text-cockpit-on-surface">{body.detail}</DialogDescription>
              </div>
            </div>

            {planName && body.required_plan_price_month !== null && (
              <p className="rounded-xl bg-cockpit-surface-container px-4 py-3 text-sm text-cockpit-on-surface">
                <span className="font-semibold">{planName}</span> : {formatFcfa(body.required_plan_price_month)} par mois
              </p>
            )}

            {planName && !isOwner && (
              <p className="text-sm text-cockpit-on-surface-variant">
                Voyez avec la propriétaire pour passer à {planName}.
              </p>
            )}

            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <CockpitButton type="button" variant="secondary" onClick={close}>Fermer</CockpitButton>
              {planName && isOwner && body.required_plan && (
                <CockpitButton asChild>
                  <Link href={vendorHref(`/vendeur/abonnement?offre=${body.required_plan}`)} onClick={close}>
                    Choisir {planName}
                  </Link>
                </CockpitButton>
              )}
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default PlanUpgradePrompt;
