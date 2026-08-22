import { Phone, MessageCircle, Truck } from 'lucide-react';
import type { Vendor } from '@/src/hooks/useVendor';

interface VendorContactStripProps {
  vendor: Vendor;
  className?: string;
}

const VendorContactStrip = ({ vendor, className = '' }: VendorContactStripProps) => {
  const hasContact = vendor.phone || vendor.whatsapp_number || vendor.delivery_zones.length > 0;
  if (!hasContact) return null;

  return (
    <div className={`flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm text-body ${className}`}>
      {vendor.phone && (
        <span className="flex items-center gap-1.5">
          <Phone className="w-4 h-4" />
          {vendor.phone}
        </span>
      )}
      {vendor.whatsapp_number && (
        <a
          href={`https://wa.me/${vendor.whatsapp_number.replace(/\D/g, '')}`}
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
