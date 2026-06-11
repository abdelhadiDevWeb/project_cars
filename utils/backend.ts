const DEFAULT_BACKEND_URL = "http://localhost:7000";

/** Local Bun server is HTTP; https://localhost in .env breaks dev proxy and Socket.IO. */
function normalizeBackendUrl(url: string): string {
  const trimmed = url.replace(/\/$/, "");
  if (/^https:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(trimmed)) {
    return trimmed.replace(/^https:/i, "http:");
  }
  return trimmed;
}

/**
 * Get the backend URL from environment variables
 * Falls back to default if not set
 *
 * Note: For client-side access, use NEXT_PUBLIC_BACKEND_URL in .env.local
 */
export function getBackendUrl(): string {
  // In Next.js, environment variables prefixed with NEXT_PUBLIC_ are available on the client
  if (typeof window !== 'undefined') {
    const backendUrl =
      process.env.NEXT_PUBLIC_BACKEND_URL || DEFAULT_BACKEND_URL;
    return normalizeBackendUrl(backendUrl);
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
