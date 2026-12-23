'use client';

import { useEffect, useRef, useState } from 'react';
import { useT } from '../utils/i18n';
import { parseAlgeriaAdminFromComponents } from '../utils/algeriaGeocode';
import { DEFAULT_CENTER, GOOGLE_CLOUD_BILLING_URL } from './workshopLocationShared';
import type { CarLocationValue } from './CarLocationPicker';

declare global {
  interface Window {
    gm_authFailure?: () => void;
  }
}

const mapsAuthFailureListeners = new Set<() => void>();

function notifyMapsAuthFailure() {
  mapsAuthFailureListeners.forEach((fn) => {
    try {
      fn();
    } catch {
      /* ignore */
    }
  });
}

let gmAuthFailureHookInstalled = false;

function installGmAuthFailureHookOnce() {
  if (typeof window === 'undefined' || gmAuthFailureHookInstalled) return;
  gmAuthFailureHookInstalled = true;
  window.gm_authFailure = () => {
    notifyMapsAuthFailure();
  };
}

let mapsScriptPromise: Promise<void> | null = null;

function ensureGoogleMaps(apiKey: string): Promise<void> {
  if (typeof window === 'undefined') return Promise.reject(new Error('SSR'));
  if (window.google?.maps) return Promise.resolve();

  if (!mapsScriptPromise) {
    mapsScriptPromise = new Promise((resolve, reject) => {
      installGmAuthFailureHookOnce();
      const id = 'google-maps-js';
      const existing = document.getElementById(id) as HTMLScriptElement | null;
      if (existing) {
        existing.addEventListener('load', () => resolve());
        existing.addEventListener('error', () => reject(new Error('Maps script error')));
        if (window.google?.maps) resolve();
        return;
      }
      const script = document.createElement('script');
      script.id = id;
      script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}&libraries=places`;
      script.async = true;
      script.defer = true;
      script.onload = () => resolve();
      script.onerror = () => reject(new Error('Maps script error'));
      document.head.appendChild(script);
    });
  }
  return mapsScriptPromise;
}

type CarLocationMapGoogleProps = {
  apiKey?: string;
  value: CarLocationValue;
  onChange: (value: CarLocationValue) => void;
  onBillingFailure?: () => void;
};

export default function CarLocationMapGoogle({
  apiKey,
  value,
  onChange,
  onBillingFailure,
}: CarLocationMapGoogleProps) {
  const t = useT();
  const mapRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const mapInstanceRef = useRef<google.maps.Map | null>(null);
  const markerRef = useRef<google.maps.Marker | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const valueRef = useRef(value);
  valueRef.current = value;
  const onBillingFailureRef = useRef(onBillingFailure);
  onBillingFailureRef.current = onBillingFailure;

  const [loadError, setLoadError] = useState<string | null>(null);
  const [geoBusy, setGeoBusy] = useState(false);

  const applyGeocode = (lat: number, lng: number, result: google.maps.GeocoderResult) => {
    const admin = parseAlgeriaAdminFromComponents(result.address_components);
    onChangeRef.current({
      lat,
      lng,
      formattedAddress: result.formatted_address || valueRef.current.formattedAddress,
      commune: admin.commune || valueRef.current.commune,
      wilaya: admin.wilaya || valueRef.current.wilaya,
      daira: admin.daira || valueRef.current.daira,
    });
  };

  useEffect(() => {
    if (!apiKey) {
      setLoadError(t('Ajoutez NEXT_PUBLIC_GOOGLE_MAPS_API_KEY dans client/.env.local'));
      onBillingFailureRef.current?.();
      return;
    }

    let cancelled = false;
    setLoadError(null);

    const onMapsAuthFailure = () => {
      if (cancelled) return;
      setLoadError(
        t('Google Maps : facturation non activée. Basculement vers OpenStreetMap.'),
      );
      onBillingFailureRef.current?.();
    };
    installGmAuthFailureHookOnce();
    mapsAuthFailureListeners.add(onMapsAuthFailure);

    (async () => {
      try {
        await ensureGoogleMaps(apiKey);
        if (cancelled || !mapRef.current || !inputRef.current) return;

        const g = window.google!.maps;
        const hasPin = value.lat != null && value.lng != null;
        const center = hasPin ? { lat: value.lat!, lng: value.lng! } : DEFAULT_CENTER;

        const map = new g.Map(mapRef.current, {
          center,
          zoom: hasPin ? 14 : 6,
          mapTypeControl: false,
          streetViewControl: false,
          fullscreenControl: true,
        });
        mapInstanceRef.current = map;

        const marker = new g.Marker({ map, position: center, draggable: true });
        markerRef.current = marker;

        const geocoder = new g.Geocoder();

        const geocodeAt = (lat: number, lng: number) => {
          geocoder.geocode({ location: { lat, lng } }, (results, status) => {
            if (cancelled) return;
            if (status === 'OK' && results?.[0]) {
              applyGeocode(lat, lng, results[0]);
            } else {
              onChangeRef.current({ ...valueRef.current, lat, lng });
            }
          });
        };

        const autocomplete = new g.places.Autocomplete(inputRef.current, {
          fields: ['formatted_address', 'geometry', 'address_components'],
          types: ['geocode'],
          componentRestrictions: { country: 'dz' },
        });
        autocomplete.bindTo('bounds', map);

        autocomplete.addListener('place_changed', () => {
          const place = autocomplete.getPlace();
          if (!place.geometry?.location) return;
          const lat = place.geometry.location.lat();
          const lng = place.geometry.location.lng();
          map.setCenter({ lat, lng });
          map.setZoom(14);
          marker.setPosition({ lat, lng });

          const admin = parseAlgeriaAdminFromComponents(place.address_components);
          onChangeRef.current({
            lat,
            lng,
            formattedAddress: place.formatted_address || '',
            commune: admin.commune,
            wilaya: admin.wilaya,
            daira: admin.daira,
          });
        });

        marker.addListener('dragend', () => {
          const pos = marker.getPosition();
          if (!pos) return;
          geocodeAt(pos.lat(), pos.lng());
        });

        map.addListener('click', (e: google.maps.MapMouseEvent) => {
          if (!e.latLng) return;
          const lat = e.latLng.lat();
          const lng = e.latLng.lng();
          marker.setPosition({ lat, lng });
          geocodeAt(lat, lng);
        });
      } catch {
        if (!cancelled) {
          setLoadError(t('Impossible de charger Google Maps. Basculement vers OpenStreetMap.'));
          onBillingFailureRef.current?.();
        }
      }
    })();

    return () => {
      cancelled = true;
      mapsAuthFailureListeners.delete(onMapsAuthFailure);
    };
  }, [apiKey, t]);

  const useMyPosition = () => {
    if (!navigator.geolocation || !window.google?.maps) return;
    setGeoBusy(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        markerRef.current?.setPosition({ lat, lng });
        mapInstanceRef.current?.setCenter({ lat, lng });
        mapInstanceRef.current?.setZoom(14);

        const geocoder = new window.google.maps.Geocoder();
        geocoder.geocode({ location: { lat, lng } }, (results, status) => {
          setGeoBusy(false);
          if (status === 'OK' && results?.[0]) {
            applyGeocode(lat, lng, results[0]);
          } else {
            onChange({ ...value, lat, lng });
          }
        });
      },
      () => setGeoBusy(false),
      { enableHighAccuracy: true, timeout: 15000 },
    );
  };

  if (loadError && onBillingFailure) {
    return (
      <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
        {loadError}{' '}
        <a href={GOOGLE_CLOUD_BILLING_URL} target="_blank" rel="noopener noreferrer" className="font-semibold underline">
          {t('Activer la facturation Google Cloud')}
        </a>
      </p>
    );
  }

  return (
    <div className="space-y-4">
      {loadError && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">{loadError}</p>
      )}

      <div>
        <label className="mb-2 block text-sm font-medium text-gray-700">
          {t('Rechercher une adresse ou une commune')}
        </label>
        <input
          ref={inputRef}
          type="text"
          defaultValue={value.formattedAddress}
          placeholder={t('Ex: Hydra, Alger, Oran...')}
          className="w-full rounded-lg border border-gray-300 px-4 py-3 focus:border-teal-500 focus:ring-2 focus:ring-teal-500"
        />
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={useMyPosition}
          disabled={geoBusy || !!loadError}
          className="rounded-lg bg-teal-50 px-4 py-2 text-sm font-semibold text-teal-700 transition hover:bg-teal-100 disabled:opacity-50"
        >
          {geoBusy ? t('Localisation...') : t('Utiliser ma position')}
        </button>
        <p className="self-center text-xs text-gray-500">
          {t('Cliquez sur la carte ou déplacez le marqueur pour affiner')}
        </p>
      </div>

      <div ref={mapRef} className="h-52 w-full overflow-hidden rounded-xl border border-gray-200" />
    </div>
  );
}
