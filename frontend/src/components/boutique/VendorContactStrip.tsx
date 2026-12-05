import { Phone, MessageCircle, Truck } from 'lucide-react';
import type { Vendor } from '@/src/hooks/useVendor';
import { displayPhone, whatsappUrl } from '@/src/lib/phone';

interface VendorContactStripProps {
  vendor: Vendor;
  className?: string;
}

const VendorContactStrip = ({ vendor, className = '' }: VendorContactStripProps) => {
  const whatsapp = whatsappUrl(vendor.whatsapp_number);
  const hasContact = vendor.phone || whatsapp || vendor.delivery_zones.length > 0;
  if (!hasContact) return null;

  return (
    <div className={`flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm text-body ${className}`}>
      {vendor.phone && (
        <span className="flex items-center gap-1.5">
          <Phone className="w-4 h-4" />
          {displayPhone(vendor.phone)}
        </span>
      )}
      {/* wa.me exige l'indicatif du pays (221), absent des numéros enregistrés. */}
      {whatsapp && (
        <a
          href={whatsapp}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-1.5 hover:text-primary transition-colors"
        >
          <MessageCircle className="w-4 h-4" />
          WhatsApp
        </a>
      )}
      {vendor.delivery_zones.length > 0 && (
        <span className="flex items-center gap-1.5">
          <Truck className="w-4 h-4" />
          Livraison : {vendor.delivery_zones.map((z) => z.zone_name).join(', ')}
        </span>
      )}
    </div>
  );
};

export default VendorContactStrip;
