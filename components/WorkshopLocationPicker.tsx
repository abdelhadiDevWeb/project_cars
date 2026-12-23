'use client';

import { useState } from 'react';
import { getWorkshopMapProvider, type WorkshopLocationPickerProps } from './workshopLocationShared';
import WorkshopLocationPickerGoogle from './WorkshopLocationPickerGoogle';
import WorkshopLocationPickerOsm from './WorkshopLocationPickerOsm';

export type {
  WorkshopLocationAddressDetails,
  WorkshopLocationValue,
  WorkshopLocationPickerProps,
} from './workshopLocationShared';
export { GOOGLE_CLOUD_BILLING_URL, getWorkshopMapProvider } from './workshopLocationShared';
export { parseAddressDetailsFromComponents } from './WorkshopLocationPickerGoogle';

/**
 * Workshop map: Google Places (register) or OpenStreetMap (env `NEXT_PUBLIC_WORKSHOP_MAP_PROVIDER=osm`).
 * Pass `mapProvider="google"` to force Google on a specific page.
 */
export default function WorkshopLocationPicker({
  mapProvider,
  onBillingFailure,
  ...props
}: WorkshopLocationPickerProps) {
  const [forceOsm, setForceOsm] = useState(false);
  const provider = forceOsm ? 'osm' : (mapProvider ?? getWorkshopMapProvider());

  const handleBillingFailure = () => {
    setForceOsm(true);
    onBillingFailure?.();
  };

  if (provider === 'osm') {
    return <WorkshopLocationPickerOsm {...props} />;
  }
  return <WorkshopLocationPickerGoogle {...props} onBillingFailure={handleBillingFailure} />;
}
