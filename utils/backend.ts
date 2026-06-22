const DEFAULT_BACKEND_URL = "http://localhost:7000";

/** Production frontends → API when NEXT_PUBLIC_BACKEND_URL was not baked in at build. */
const PRODUCTION_API_BY_HOST: Record<string, string> = {
  "carsure.dz": "https://api.carsure.dz",
  "www.carsure.dz": "https://api.carsure.dz",
  "carsure-dz.vercel.app": "https://api.carsure.dz",
};

function isLocalhostUrl(url: string): boolean {
  return /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(url.replace(/\/$/, ""));
}

/** Local Bun server is HTTP; https://localhost in .env breaks dev proxy and Socket.IO. */
function normalizeBackendUrl(url: string): string {
  const trimmed = url.replace(/\/$/, "");
  if (/^https:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(trimmed)) {
    return trimmed.replace(/^https:/i, "http:");
  }
  return trimmed;
}

function resolveBrowserBackendUrl(): string {
  const host = window.location.hostname;
  const mapped = PRODUCTION_API_BY_HOST[host];
  if (mapped) return mapped;

  const fromEnv = (process.env.NEXT_PUBLIC_BACKEND_URL || "").trim();
  if (fromEnv && !isLocalhostUrl(fromEnv)) {
    return normalizeBackendUrl(fromEnv);
  }

  return normalizeBackendUrl(fromEnv || DEFAULT_BACKEND_URL);
}

/**
 * Get the backend URL from environment variables
 * Falls back to default if not set
 *
 * Note: For client-side access, use NEXT_PUBLIC_BACKEND_URL in .env.local
 * On carsure.dz, the API host is resolved at runtime even if the build missed env vars.
 */
export function getBackendUrl(): string {
  if (typeof window !== 'undefined') {
    return resolveBrowserBackendUrl();
  }
  const backendUrl =
    process.env.BACKEND_URL ||
    process.env.NEXT_PUBLIC_BACKEND_URL ||
    DEFAULT_BACKEND_URL;
  return normalizeBackendUrl(backendUrl);
}

/**
 * Get the full image URL from a relative path
 * Only returns URLs for database images, no fallbacks
 */
export function getImageUrl(imagePath: string): string | null {
  if (!imagePath || imagePath.trim() === '') {
    return null; // No fallback, return null if no image
  }
  
  // If already a full URL, return as is
  if (imagePath.startsWith('http://') || imagePath.startsWith('https://')) {
    return imagePath;
  }
  
  // Normalize incoming path
  const cleanPath = imagePath.startsWith('/') ? imagePath : `/${imagePath}`;
  
  // Upload assets are served by backend. Build an absolute URL so images
  // work consistently across home/details/dashboard pages in production.
  if (cleanPath.startsWith('/uploads/')) {
    const backendUrl = getBackendUrl();
    return `${backendUrl}${cleanPath}`;
  }
  
  // For other paths, return as is (they're served by Next.js)
  return cleanPath;
}
