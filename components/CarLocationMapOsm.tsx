'use client';

import { getApiUrl, safeJsonResponse } from '../utils/api';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Map, Marker, LeafletMouseEvent } from 'leaflet';
import { useT } from '../utils/i18n';
import { mergeAlgeriaAdmin, parseAlgeriaAdminFromNominatim } from '../utils/algeriaGeocode';
import { ALGERIA_BOUNDS, isAlgeriaPlaceResult } from '../utils/algeriaBounds';
import { DEFAULT_CENTER } from './workshopLocationShared';
import type { CarLocationValue } from './CarLocationPicker';

type SearchPlaceRow = {
  lat: number;
  lon: number;
  label: string;
  address?: Record<string, string>;
};

type CarLocationMapOsmProps = {
  value: CarLocationValue;
  onChange: (value: CarLocationValue) => void;
};

async function reverseGeocode(lat: number, lng: number) {
  const res = await fetch(
    getApiUrl(`/api/geocode/reverse?lat=${encodeURIComponent(String(lat))}&lon=${encodeURIComponent(String(lng))}`),
  );
  const json = (await safeJsonResponse(res)) as {
    ok?: boolean;
    data?: { display_name?: string; address?: Record<string, string> };
  };
  if (!json.ok || !json.data) {
    return { formattedAddress: '', admin: { commune: '', wilaya: '', daira: '' } };
  }
  return {
    formattedAddress: json.data.display_name || '',
    admin: parseAlgeriaAdminFromNominatim(json.data.address, json.data.display_name),
  };
}

export default function CarLocationMapOsm({ value, onChange }: CarLocationMapOsmProps) {
  const t = useT();
  const mapRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<Map | null>(null);
  const markerRef = useRef<Marker | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const valueRef = useRef(value);
  valueRef.current = value;

  const [loadError, setLoadError] = useState<string | null>(null);
  const [geoBusy, setGeoBusy] = useState(false);
  const [searchQ, setSearchQ] = useState('');
  const [searchResults, setSearchResults] = useState<SearchPlaceRow[]>([]);
  const searchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const applyLatLng = useCallback(async (lat: number, lng: number, presetAdmin?: ReturnType<typeof parseAlgeriaAdminFromNominatim>) => {
    try {
      const { formattedAddress, admin } = await reverseGeocode(lat, lng);
      const merged = mergeAlgeriaAdmin(presetAdmin ?? {}, admin);
      onChangeRef.current({
        lat,
        lng,
        formattedAddress: formattedAddress || valueRef.current.formattedAddress,
        commune: merged.commune || valueRef.current.commune,
        wilaya: merged.wilaya || valueRef.current.wilaya,
        daira: merged.daira || valueRef.current.daira,
      });
    } catch {
      onChangeRef.current({ ...valueRef.current, lat, lng });
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoadError(null);

    (async () => {
      try {
        const linkId = 'leaflet-css-car-osm';
        if (typeof document !== 'undefined' && !document.getElementById(linkId)) {
          const link = document.createElement('link');
          link.id = linkId;
          link.rel = 'stylesheet';
          link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
          document.head.appendChild(link);
        }
        const leaflet = await import('leaflet');
        const L = leaflet.default;
        if (cancelled || !mapRef.current) return;

        const icon = L.divIcon({
          className: 'car-osm-marker',
          html: '<div style="width:22px;height:22px;background:#0d9488;border:3px solid white;border-radius:50%;box-shadow:0 2px 8px rgba(0,0,0,.35)"></div>',
          iconSize: [22, 22],
          iconAnchor: [11, 11],
        });

        const hasPin = value.lat != null && value.lng != null;
        const center: [number, number] = hasPin
          ? [value.lat!, value.lng!]
          : [DEFAULT_CENTER.lat, DEFAULT_CENTER.lng];

        const algeriaBounds = L.latLngBounds(
          [ALGERIA_BOUNDS.south, ALGERIA_BOUNDS.west],
          [ALGERIA_BOUNDS.north, ALGERIA_BOUNDS.east],
        );

        const map = L.map(mapRef.current, {
          zoomControl: true,
          maxBounds: algeriaBounds,
          maxBoundsViscosity: 1.0,
        }).setView(center, hasPin ? 14 : 6);
        mapInstanceRef.current = map;

        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
          maxZoom: 19,
          attribution: '&copy; OpenStreetMap',
        }).addTo(map);

        const marker = L.marker(center, { draggable: true, icon }).addTo(map);
        markerRef.current = marker;

        marker.on('dragend', () => {
          const ll = marker.getLatLng();
          void applyLatLng(ll.lat, ll.lng);
        });

        map.on('click', (e: LeafletMouseEvent) => {
          const { lat, lng } = e.latlng;
          marker.setLatLng([lat, lng]);
          void applyLatLng(lat, lng);
        });

        if (hasPin) void applyLatLng(value.lat!, value.lng!);
      } catch (e: unknown) {
        if (!cancelled) {
          setLoadError(e instanceof Error ? e.message : t('Impossible de charger la carte OpenStreetMap'));
        }
      }
    })();

    return () => {
      cancelled = true;
      if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
      mapInstanceRef.current?.remove();
      mapInstanceRef.current = null;
      markerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const runSearch = useCallback(async (q: string) => {
    const query = q.trim();
    if (query.length < 2) {
      setSearchResults([]);
      return;
    }
    try {
      const res = await fetch(getApiUrl(`/api/geocode/search?q=${encodeURIComponent(query)}`));
      const json = (await safeJsonResponse(res)) as {
        ok?: boolean;
        data?: { lat: string; lon: string; display_name?: string; address?: Record<string, string> }[];
      };
      if (!json.ok || !Array.isArray(json.data)) {
        setSearchResults([]);
        return;
      }
      setSearchResults(
        json.data
          .filter((row) => isAlgeriaPlaceResult(row))
          .map((row) => ({
            lat: Number(row.lat),
            lon: Number(row.lon),
            label: row.display_name || `${row.lat},${row.lon}`,
            address: row.address,
          })),
      );
    } catch {
      setSearchResults([]);
    }
  }, []);

  const pickSearchResult = (row: SearchPlaceRow) => {
    const adminFromSearch = parseAlgeriaAdminFromNominatim(row.address, row.label);
    setSearchQ(row.label);
    setSearchResults([]);
    markerRef.current?.setLatLng([row.lat, row.lon]);
    mapInstanceRef.current?.setView([row.lat, row.lon], 14);
    onChangeRef.current({
      lat: row.lat,
      lng: row.lon,
      formattedAddress: row.label,
      commune: adminFromSearch.commune,
      wilaya: adminFromSearch.wilaya,
      daira: adminFromSearch.daira,
    });
    void applyLatLng(row.lat, row.lon, adminFromSearch);
  };

  const useMyPosition = () => {
    if (!navigator.geolocation) return;
    setGeoBusy(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        markerRef.current?.setLatLng([lat, lng]);
        mapInstanceRef.current?.setView([lat, lng], 14);
        void applyLatLng(lat, lng).finally(() => setGeoBusy(false));
      },
      () => setGeoBusy(false),
      { enableHighAccuracy: true, timeout: 15000 },
    );
  };

  return (
    <div className="space-y-4">
      <p className="rounded-lg border border-teal-200 bg-teal-50 px-4 py-2 text-sm text-teal-900">
        {t('Carte OpenStreetMap — résultats limités à l’Algérie. Recherchez ou cliquez sur la carte.')}
      </p>

      {loadError && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">{loadError}</p>
      )}

      <div className="relative z-[100]">
        <label className="mb-2 block text-sm font-medium text-gray-700">
          {t('Rechercher une adresse ou une commune')}
        </label>
        <input
          type="text"
          value={searchQ}
          onChange={(e) => {
            const q = e.target.value;
            setSearchQ(q);
            if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
            searchTimerRef.current = setTimeout(() => void runSearch(q), 350);
          }}
          placeholder={t('Ex: Hydra, Alger, Oran...')}
          className="w-full rounded-lg border border-gray-300 px-4 py-3 focus:border-teal-500 focus:ring-2 focus:ring-teal-500"
        />
        {searchResults.length > 0 && (
          <ul className="absolute z-[100] mt-1 max-h-48 w-full overflow-y-auto rounded-lg border border-gray-200 bg-white shadow-lg">
            {searchResults.map((row) => (
              <li key={`${row.lat}-${row.lon}-${row.label}`}>
                <button
                  type="button"
                  onClick={() => pickSearchResult(row)}
                  className="w-full px-4 py-2 text-left text-sm text-gray-800 hover:bg-teal-50"
                >
                  {row.label}
                </button>
              </li>
            ))}
          </ul>
        )}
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

      <div ref={mapRef} className="relative z-0 h-52 w-full overflow-hidden rounded-xl border border-gray-200" />
    </div>
  );
}
