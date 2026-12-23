/** Sponsor payment API — uses backend URL directly (CORS allowed for carsure.dz). */
import { getApiUrl, safeJsonResponse } from './api';

const sponsorPaymentPath = (suffix: string) => getApiUrl(`/api/sponsor/payment${suffix}`);

/** Seller my-cars page with Sponsor tab — used for return URLs and browser back stack. */
export const SPONSOR_SELLER_MY_CARS_PATH = '/dashboard-seller/my-cars?filter=sponsor';

export interface SponsorPlan {
  id: string;
  duration: number;
  price: number;
}

export interface CarSponsor {
  id?: string;
  _id: string;
  id_car: string | Record<string, unknown>;
  start_date: string;
  end_date: string;
  duration: number;
  price: number;
  status: boolean;
  payment_status?: 'pending' | 'paid' | 'failed' | 'cancelled';
}

const CHECKOUT_FETCH_TIMEOUT_MS = 35_000;

/** Public listing sponsor (from /car/active) — must be within start/end window. */
export function isPublicCarSponsorActive(
  sponsor: { start_date?: string; end_date?: string } | undefined | null,
  now: number = Date.now()
): boolean {
  if (!sponsor?.end_date) return false;
  const end = new Date(sponsor.end_date).getTime();
  if (!Number.isFinite(end) || end <= now) return false;
  if (sponsor.start_date) {
    const start = new Date(sponsor.start_date).getTime();
    if (Number.isFinite(start) && start > now) return false;
  }
  return true;
}

export function isSponsorActive(s: CarSponsor, now: number): boolean {
  return (
    s.payment_status === 'paid' &&
    s.status === true &&
    new Date(s.end_date).getTime() > now
  );
}

export function isPendingSponsorPayment(s: CarSponsor): boolean {
  return s.payment_status === 'pending' && s.status !== true;
}

export function formatSponsorCountdown(endDate: string, now: number): string {
  const diff = new Date(endDate).getTime() - now;
  if (diff <= 0) return 'Expiré';
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
  const mins = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
  const parts: string[] = [];
  if (days > 0) parts.push(`${days}j`);
  if (hours > 0) parts.push(`${hours}h`);
  parts.push(`${mins}min`);
  return parts.join(' ');
}

export async function fetchSponsorCheckoutUrl(
  sponsorId: string,
  t: (key: string) => string,
  returnPath?: string
): Promise<{ ok?: boolean; checkout_url?: string; already_paid?: boolean; message?: string }> {
  const token = localStorage.getItem('token');
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), CHECKOUT_FETCH_TIMEOUT_MS);

  try {
    const body: Record<string, string> = { sponsor_id: sponsorId };
    if (returnPath?.trim()) {
      body.return_path = returnPath.trim();
    }

    const res = await fetch(sponsorPaymentPath('/create-checkout'), {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const data = (await safeJsonResponse(res)) ?? {};
    if (!res.ok || !data.ok) {
      const detail =
        data?.message ||
        (Array.isArray(data?.errors) ? data.errors[0] : undefined);
      return {
        message:
          detail ||
          (res.status
            ? `${t('Erreur lors de la création du paiement')} (${res.status})`
            : t('Erreur lors de la création du paiement')),
      };
    }
    return data;
  } catch (err: unknown) {
    if (err instanceof Error && err.name === 'AbortError') {
      return { message: t('Délai dépassé — réessayez ou vérifiez votre connexion') };
    }
    return { message: t('Erreur de connexion') };
  } finally {
    clearTimeout(timeoutId);
  }
}

export function redirectToChargilyCheckout(
  checkoutUrl: string,
  onInvalid: () => void,
  options?: { historyPath?: string }
): void {
  const url = checkoutUrl.trim();
  if (!url.startsWith('http://') && !url.startsWith('https://')) {
    onInvalid();
    return;
  }
  // Keep my-cars in history so browser Back returns here (replace() removed that entry).
  if (options?.historyPath) {
    window.history.replaceState(null, '', options.historyPath);
  }
  window.location.assign(url);
}

export async function pollSponsorPaymentStatus(
  sponsorId: string,
  maxAttempts = 8,
  intervalMs = 1500
): Promise<boolean> {
  const token = localStorage.getItem('token');
  for (let attempt = 0; attempt <= maxAttempts; attempt++) {
    try {
      const res = await fetch(sponsorPaymentPath(`/status/${sponsorId}`), {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await safeJsonResponse(res);
      if (res.ok && data?.ok && data.payment_status === 'paid' && data.status) {
        return true;
      }
    } catch {
      /* retry */
    }
    if (attempt < maxAttempts) {
      await new Promise((r) => setTimeout(r, intervalMs));
    }
  }
  return false;
}

export function sponsorMatchesCarId(s: CarSponsor, carId: string): boolean {
  const raw = s.id_car;
  if (typeof raw === 'string') return raw === carId;
  if (raw && typeof raw === 'object') {
    const id = (raw as { _id?: string; id?: string })._id || (raw as { id?: string }).id;
    return id === carId;
  }
  return false;
}
