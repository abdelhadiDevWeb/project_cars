'use client';

import { useState } from 'react';
import { useT } from '../utils/i18n';
import { getWorkshopMapProvider } from './workshopLocationShared';
import CarLocationMapGoogle from './CarLocationMapGoogle';
import CarLocationMapOsm from './CarLocationMapOsm';

export type CarLocationValue = {
  lat: number | null;
  lng: number | null;
  formattedAddress: string;
  commune: string;
  wilaya: string;
  daira: string;
};

type CarLocationPickerProps = {
  apiKey?: string;
  value: CarLocationValue;
  onChange: (value: CarLocationValue) => void;
  className?: string;
};

/**
 * Car location: Google Maps or OpenStreetMap (set NEXT_PUBLIC_WORKSHOP_MAP_PROVIDER=osm).
 * Falls back to OSM automatically if Google billing is not enabled.
 */
export default function CarLocationPicker({
  apiKey,
  value,
  onChange,
  className = '',
}: CarLocationPickerProps) {
  const t = useT();
  const [forceOsm, setForceOsm] = useState(() => getWorkshopMapProvider() === 'osm');
  const useOsm = forceOsm;

  const handleFieldChange = (field: 'commune' | 'wilaya' | 'daira', text: string) => {
    onChange({ ...value, [field]: text });
  };

  return (
    <div className={`space-y-4 ${className}`}>
      {useOsm ? (
        <CarLocationMapOsm value={value} onChange={onChange} />
      ) : (
        <CarLocationMapGoogle
          apiKey={apiKey}
          value={value}
          onChange={onChange}
          onBillingFailure={() => setForceOsm(true)}
        />
      )}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div>
          <label htmlFor="car-commune" className="mb-2 block text-sm font-medium text-gray-700">
            {t('Commune')} *
          </label>
          <input
            id="car-commune"
            type="text"
            value={value.commune}
            onChange={(e) => handleFieldChange('commune', e.target.value)}
            className="w-full rounded-lg border border-gray-300 px-4 py-3 focus:border-teal-500 focus:ring-2 focus:ring-teal-500"
            placeholder={t('Ex: Bab Ezzouar')}
          />
        </div>
        <div>
          <label htmlFor="car-wilaya" className="mb-2 block text-sm font-medium text-gray-700">
            {t('Wilaya')} *
          </label>
          <input
            id="car-wilaya"
            type="text"
            value={value.wilaya}
            onChange={(e) => handleFieldChange('wilaya', e.target.value)}
            className="w-full rounded-lg border border-gray-300 px-4 py-3 focus:border-teal-500 focus:ring-2 focus:ring-teal-500"
            placeholder={t('Ex: Alger')}
          />
        </div>
        <div>
          <label htmlFor="car-daira" className="mb-2 block text-sm font-medium text-gray-700">
            {t('Daira')}
          </label>
          <input
            id="car-daira"
            type="text"
            value={value.daira}
            onChange={(e) => handleFieldChange('daira', e.target.value)}
            className="w-full rounded-lg border border-gray-300 px-4 py-3 focus:border-teal-500 focus:ring-2 focus:ring-teal-500"
            placeholder={t('Ex: Hussein Dey')}
          />
        </div>
      </div>
    </div>
  );
}
