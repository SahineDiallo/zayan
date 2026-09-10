'use client';

import { useMemo } from 'react';
import Select from '@/src/components/ui/select';
import { useVendor } from '@/src/hooks/useVendor';
import { useVendorLocationsFlat } from '@/src/hooks/useVendorLocations';
import type { Location } from '@/src/lib/api';

interface LocationPickerProps {
  value: string | null;
  onChange: (locationPkId: string | null) => void;
  wrapperClassName?: string;
  className?: string;
  id?: string;
}

// Indented flat list (rather than a full breadcrumb drill-down, reserved for
// the /vendeur/emplacements management page) — picking one location inline
// in a variant row doesn't warrant a modal.
const buildIndentedOptions = (locations: Location[]) => {
  const byId = new Map(locations.map((l) => [l.pkId, l]));
  const depthOf = (loc: Location): number => {
    let depth = 0;
    let current: Location | undefined = loc;
    while (current?.parent) {
      depth += 1;
      current = byId.get(current.parent.pkId);
    }
    return depth;
  };
  return [...locations]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((loc) => ({ ...loc, depth: depthOf(loc) }));
};

const LocationPicker = ({ value, onChange, wrapperClassName, className, id }: LocationPickerProps) => {
  const { vendor } = useVendor();
  const { locations } = useVendorLocationsFlat(vendor?.id);
  const options = useMemo(() => buildIndentedOptions(locations), [locations]);

  return (
    <Select
      id={id}
      value={value ?? ''}
      onChange={(e) => onChange(e.target.value || null)}
      wrapperClassName={wrapperClassName}
      className={className}
    >
      <option value="">Aucun emplacement</option>
      {options.map((opt) => (
        <option key={opt.pkId} value={opt.pkId}>
          {'  '.repeat(opt.depth)}
          {opt.depth > 0 ? '↳ ' : ''}
          {opt.name}
        </option>
      ))}
    </Select>
  );
};

export default LocationPicker;
