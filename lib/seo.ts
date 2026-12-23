/**
 * Server-only SEO helpers (used by metadata routes and route layouts).
 * Every fetch is cached (ISR) and failure-tolerant: SEO must never break page rendering.
 */
export const SITE_URL = (process.env.NEXT_PUBLIC_APP_URL || "https://carsure.dz").replace(/\/+$/, "");
export const SITE_NAME = "CarSure DZ";
export const DEFAULT_DESCRIPTION =
  "Plateforme de confiance pour acheter et vendre des véhicules d'occasion certifiés en Algérie. Véhicules vérifiés par des ateliers agréés.";

const API_URL = (process.env.BACKEND_URL || process.env.NEXT_PUBLIC_BACKEND_URL || "https://api.carsure.dz").replace(
  /\/+$/,
  "",
);

export async function fetchApi<T>(path: string, revalidate = 300): Promise<T | null> {
  try {
    const res = await fetch(`${API_URL}${path}`, {
      next: { revalidate },
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export function absoluteImage(path?: string | null): string | undefined {
  if (!path) return undefined;
  if (/^https?:\/\//i.test(path)) return path;
  return `${API_URL}${path.startsWith("/") ? path : `/${path}`}`;
}

export function isObjectId(id: string): boolean {
  return /^[a-f0-9]{24}$/i.test(id);
}

export function truncate(text: string, max = 160): string {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}
