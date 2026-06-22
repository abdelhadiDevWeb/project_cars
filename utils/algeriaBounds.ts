/** Algeria geographic bounds (approx.) */
export const ALGERIA_BOUNDS = {
  south: 19.057441,
  north: 37.118381,
  west: -8.684399,
  east: 11.999506,
} as const;

export function isInAlgeriaBounds(lat: number, lon: number): boolean {
  return (
    lat >= ALGERIA_BOUNDS.south &&
    lat <= ALGERIA_BOUNDS.north &&
    lon >= ALGERIA_BOUNDS.west &&
    lon <= ALGERIA_BOUNDS.east
  );
}

/** Keep only geocoder rows inside Algeria (coords + label check). */
export function isAlgeriaPlaceResult(row: {
  lat?: string | number;
  lon?: string | number;
  display_name?: string;
  address?: Record<string, string>;
}): boolean {
  const lat = Number(row.lat);
  const lon = Number(row.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || !isInAlgeriaBounds(lat, lon)) {
    return false;
  }

  const code = String(row.address?.country_code ?? '').toLowerCase();
  if (code && code !== 'dz') return false;

  const name = String(row.display_name ?? '').toLowerCase();
  const foreignHints = [
    ", france",
    ", tunisia",
    ", tunisie",
    ", morocco",
    ", maroc",
    ", libya",
    ", libye",
    ", spain",
    ", espagne",
    ", mali",
    ", niger",
    ", mauritania",
    ", mauritanie",
  ];
  return !foreignHints.some((hint) => name.includes(hint));
}
