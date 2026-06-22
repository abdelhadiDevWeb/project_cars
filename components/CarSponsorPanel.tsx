'use client';

import { getApiUrl, safeJsonResponse } from "../utils/api";
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useT } from '../utils/i18n';
import {
  type CarSponsor,
  type SponsorPlan,
  fetchSponsorCheckoutUrl,
  formatSponsorCountdown,
  isPendingSponsorPayment,
  isSponsorActive,
  pollSponsorPaymentStatus,
  redirectToChargilyCheckout,
  sponsorMatchesCarId,
} from '../utils/sponsorPayment';

interface CarSponsorPanelProps {
  carId: string;
  carLabel: string;
}

export default function CarSponsorPanel({ carId, carLabel }: CarSponsorPanelProps) {
  const t = useT();
  const router = useRouter();
  const searchParams = useSearchParams();
  const returnPath = `/cars/${carId}`;

  const [sponsor, setSponsor] = useState<CarSponsor | null>(null);
  const [loading, setLoading] = useState(true);
  const [now, setNow] = useState(Date.now());

  const [showPlanModal, setShowPlanModal] = useState(false);
  const [plans, setPlans] = useState<SponsorPlan[]>([]);
  const [loadingPlans, setLoadingPlans] = useState(false);
  const [selectedPlanId, setSelectedPlanId] = useState('');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');

  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [paymentPlan, setPaymentPlan] = useState<SponsorPlan | null>(null);
  const [createdSponsorId, setCreatedSponsorId] = useState<string | null>(null);
  const [payingNow, setPayingNow] = useState(false);
  const [paymentDone, setPaymentDone] = useState(false);
  const [paymentError, setPaymentError] = useState('');
  const [verifyingPayment, setVerifyingPayment] = useState(false);

  const fetchCarSponsor = useCallback(async () => {
    try {
      setLoading(true);
      const token = localStorage.getItem('token');
      if (!token) {
        setSponsor(null);
        return;
      }
      const res = await fetch(getApiUrl('/api/sponsor/my-sponsors'), {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await safeJsonResponse(res);
      if (res.ok && data.ok && Array.isArray(data.sponsors)) {
        const match =
          (data.sponsors as CarSponsor[]).find((s) => sponsorMatchesCarId(s, carId)) ?? null;
        setSponsor(match);
      } else {
        setSponsor(null);
      }
    } catch {
      setSponsor(null);
    } finally {
      setLoading(false);
    }
  }, [carId]);

  useEffect(() => {
    void fetchCarSponsor();
  }, [fetchCarSponsor]);

  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(interval);
  }, []);

  // Return from Chargily on this car page
  useEffect(() => {
    const paymentResult = searchParams.get('sponsor_payment');
    const sponsorId = searchParams.get('sponsor_id');
    if (!paymentResult || !sponsorId) return;

    const clearQuery = () => {
      router.replace(returnPath, { scroll: false });
    };

    if (paymentResult === 'success') {
      setCreatedSponsorId(sponsorId);
      setShowPaymentModal(true);
      setPaymentDone(false);
      setPaymentError('');
      setVerifyingPayment(true);

      void (async () => {
        const paid = await pollSponsorPaymentStatus(sponsorId);
        setVerifyingPayment(false);
        if (paid) {
          setPaymentDone(true);
          void fetchCarSponsor();
        } else {
          setPaymentError(
            t('Paiement reçu — activation en cours. Actualisez dans quelques instants.')
          );
          void fetchCarSponsor();
        }
        clearQuery();
      })();
    } else if (paymentResult === 'failed') {
      setCreatedSponsorId(sponsorId);
      setShowPaymentModal(true);
      setPaymentDone(false);
      setPaymentError(t('Paiement annulé ou échoué. Vous pouvez réessayer.'));
      clearQuery();
    }
  }, [searchParams, router, returnPath, t, fetchCarSponsor]);

  const active = sponsor ? isSponsorActive(sponsor, now) : false;
  const pending = sponsor ? isPendingSponsorPayment(sponsor) : false;
  const canCreate = !sponsor || (!active && !pending);

  const openPlanModal = useCallback(async () => {
    setSelectedPlanId('');
    setCreateError('');
    setShowPlanModal(true);
    setLoadingPlans(true);
    try {
      const res = await fetch(getApiUrl('/api/sponsor/plans'));
      const data = await safeJsonResponse(res);
      setPlans(res.ok && data.ok ? data.plans : []);
    } catch {
      setPlans([]);
    } finally {
      setLoadingPlans(false);
    }
  }, []);

  const submitCreate = useCallback(async () => {
    if (!selectedPlanId) return;
    const plan = plans.find((p) => p.id === selectedPlanId) || null;
    setCreating(true);
    setCreateError('');

    try {
      const token = localStorage.getItem('token');
      const res = await fetch(getApiUrl('/api/sponsor/create'), {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ id_car: carId, id_abonnement: selectedPlanId }),
      });
      const data = await safeJsonResponse(res);
      if (!res.ok || !data.ok) {
        setCreateError(data?.message || t('Erreur lors de la création du sponsor'));
        setCreating(false);
        return;
      }

      const sponsorId =
        data.sponsor?.id || data.sponsor?._id || data.sponsor_id || null;
      setCreatedSponsorId(sponsorId);
      setPaymentPlan(plan);
      setPaymentDone(false);
      setPaymentError('');
      setShowPlanModal(false);
      setShowPaymentModal(true);
      void fetchCarSponsor();
    } catch {
      setCreateError(t('Erreur de connexion'));
    } finally {
      setCreating(false);
    }
  }, [selectedPlanId, plans, carId, t, fetchCarSponsor]);

  const handlePayNow = useCallback(async () => {
    const sponsorId = createdSponsorId || sponsor?._id || sponsor?.id;
    if (!sponsorId) {
      setPaymentError(t('Sponsor introuvable'));
      return;
    }

    setPayingNow(true);
    setPaymentError('');

    const data = await fetchSponsorCheckoutUrl(sponsorId, t, returnPath);

    if (data.message) {
      setPaymentError(data.message);
      setPayingNow(false);
      return;
    }

    if (data.already_paid) {
      setPaymentDone(true);
      setPayingNow(false);
      void fetchCarSponsor();
      return;
    }

    if (data.checkout_url) {
      redirectToChargilyCheckout(
        data.checkout_url,
        () => {
          setPaymentError(t('URL de paiement indisponible'));
          setPayingNow(false);
        },
        { historyPath: returnPath }
      );
      return;
    }

    setPaymentError(t('URL de paiement indisponible'));
    setPayingNow(false);
  }, [createdSponsorId, sponsor, t, returnPath, fetchCarSponsor]);

  const openPayForPending = useCallback(() => {
    if (!sponsor) return;
    setCreatedSponsorId(sponsor._id || sponsor.id || null);
    setPaymentPlan({
      id: '',
      duration: sponsor.duration,
      price: sponsor.price,
    });
    setPaymentDone(false);
    setPaymentError('');
    setShowPaymentModal(true);
  }, [sponsor]);

  const countdown = useMemo(() => {
    if (!sponsor || !active) return '';
    return formatSponsorCountdown(sponsor.end_date, now);
  }, [sponsor, active, now]);

  if (loading) {
    return (
      <div className="p-4 bg-purple-50 border border-purple-200 rounded-2xl animate-pulse h-24" />
    );
  }

  return (
    <>
      <div className="p-5 bg-gradient-to-br from-purple-50 via-indigo-50 to-violet-50 border-2 border-purple-200 rounded-2xl space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-gradient-to-br from-purple-600 to-indigo-600 rounded-xl flex items-center justify-center shadow-md">
            <svg className="w-5 h-5 text-white" fill="currentColor" viewBox="0 0 20 20">
              <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
            </svg>
          </div>
          <div>
            <h3 className="font-bold text-gray-900">{t('Sponsoriser cette voiture')}</h3>
            <p className="text-xs text-gray-600">{carLabel}</p>
          </div>
        </div>

        {active && sponsor ? (
          <div className="bg-white rounded-xl p-4 border border-purple-200 text-center">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-gradient-to-r from-purple-600 to-indigo-600 text-white text-xs font-bold rounded-full mb-2">
              <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
              {t('Actif')}
            </span>
            <p className="text-xs text-purple-600 font-medium">{t('Temps restant')}</p>
            <p className="text-xl font-bold text-purple-700">{countdown}</p>
            <p className="text-xs text-gray-500 mt-2">
              {t('Fin')}: {new Date(sponsor.end_date).toLocaleDateString('fr-FR')}
            </p>
          </div>
        ) : pending && sponsor ? (
          <div className="space-y-3">
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-center">
              <p className="text-sm font-semibold text-amber-700">
                {t('Paiement requis pour activer le sponsor')}
              </p>
              <p className="text-xs text-amber-600 mt-1">
                {sponsor.price.toLocaleString()} {t('DA')} · {sponsor.duration} {t('jours')}
              </p>
            </div>
            <button
              type="button"
              onClick={openPayForPending}
              className="w-full py-3 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white rounded-xl font-semibold transition-all shadow-lg"
            >
              {t('Payer avec Chargily')}
            </button>
          </div>
        ) : canCreate ? (
          <div className="space-y-2">
            <p className="text-sm text-gray-600">{t('Sponsorisez une voiture pour la mettre en avant')}</p>
            <button
              type="button"
              onClick={openPlanModal}
              className="w-full py-3 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white rounded-xl font-semibold transition-all shadow-lg flex items-center justify-center gap-2"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
              </svg>
              {t('Créer un sponsor')}
            </button>
          </div>
        ) : null}
      </div>

      {/* Plan picker modal */}
      {showPlanModal && (
        <div className="fixed inset-0 bg-gray-500/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-3xl shadow-2xl max-w-lg w-full border border-gray-200 overflow-hidden">
            <div className="p-6 bg-gradient-to-r from-purple-600 to-indigo-600">
              <h2 className="text-xl font-bold text-white">{t('Choisir un plan')}</h2>
              <p className="text-purple-100 text-sm mt-1">{carLabel}</p>
            </div>
            <div className="p-6">
              {createError && (
                <div className="mb-4 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-sm">
                  {createError}
                </div>
              )}
              {loadingPlans ? (
                <div className="flex justify-center py-8">
                  <svg className="animate-spin h-8 w-8 text-purple-500" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                  </svg>
                </div>
              ) : plans.length === 0 ? (
                <p className="text-center text-gray-500 py-6">{t('Aucun plan disponible')}</p>
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  {plans.map((plan) => (
                    <button
                      key={plan.id}
                      type="button"
                      onClick={() => setSelectedPlanId(plan.id)}
                      className={`p-4 rounded-xl border-2 transition-all text-center ${
                        selectedPlanId === plan.id
                          ? 'border-purple-500 bg-purple-50 shadow-md'
                          : 'border-gray-200 hover:border-purple-300'
                      }`}
                    >
                      <p className="text-2xl font-bold text-purple-700">{plan.duration}</p>
                      <p className="text-xs text-gray-500 mb-1">{t('jours')}</p>
                      <p className="text-sm font-bold">{plan.price.toLocaleString()} {t('DA')}</p>
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="p-6 border-t flex gap-3">
              <button
                type="button"
                onClick={() => setShowPlanModal(false)}
                className="px-5 py-2.5 bg-gray-100 hover:bg-gray-200 rounded-xl font-semibold text-gray-700"
              >
                {t('Annuler')}
              </button>
              <button
                type="button"
                onClick={submitCreate}
                disabled={!selectedPlanId || creating}
                className="flex-1 py-2.5 bg-gradient-to-r from-purple-600 to-indigo-600 text-white rounded-xl font-semibold disabled:opacity-50"
              >
                {creating ? t('Création...') : t('Confirmer')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Payment modal */}
      {showPaymentModal && (
        <div className="fixed inset-0 bg-gray-500/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-3xl shadow-2xl max-w-md w-full border border-gray-200 overflow-hidden">
            {verifyingPayment ? (
              <div className="p-8 text-center">
                <svg className="animate-spin h-12 w-12 text-purple-500 mx-auto mb-4" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                </svg>
                <h2 className="text-xl font-bold text-gray-900 mb-2">{t('Vérification du paiement...')}</h2>
                <p className="text-sm text-gray-500">{t('Merci de patienter')}</p>
              </div>
            ) : !paymentDone ? (
              <div className="p-8 text-center">
                <h2 className="text-xl font-bold text-gray-900 mb-1">{t('Paiement du sponsor')}</h2>
                <p className="text-sm text-gray-500 mb-2">{carLabel}</p>
                <p className="text-xs text-teal-600 font-medium mb-6">
                  {t('Paiement sécurisé via Chargily Pay (CIB / Edahabia)')}
                </p>
                {paymentPlan && (
                  <div className="bg-gray-50 rounded-xl p-4 space-y-2 text-left mb-4 text-sm">
                    <div className="flex justify-between">
                      <span className="text-gray-500">{t('Durée')}</span>
                      <span className="font-semibold">{paymentPlan.duration} {t('jours')}</span>
                    </div>
                    <div className="flex justify-between border-t border-gray-200 pt-2">
                      <span className="text-gray-500">{t('Total à payer')}</span>
                      <span className="font-bold text-purple-700 text-lg">
                        {paymentPlan.price.toLocaleString()} {t('DA')}
                      </span>
                    </div>
                  </div>
                )}
                {paymentError && (
                  <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700 text-left">
                    {paymentError}
                  </div>
                )}
                <button
                  type="button"
                  onClick={handlePayNow}
                  disabled={payingNow}
                  className="w-full py-3 bg-gradient-to-r from-purple-600 to-indigo-600 text-white rounded-xl font-semibold disabled:opacity-50"
                >
                  {payingNow ? t('Redirection...') : t('Payer avec Chargily')}
                </button>
                <button
                  type="button"
                  onClick={() => setShowPaymentModal(false)}
                  className="mt-3 w-full py-2 text-sm text-gray-500 hover:text-gray-700"
                >
                  {t('Payer plus tard')}
                </button>
              </div>
            ) : (
              <div className="p-8 text-center">
                <h2 className="text-xl font-bold text-gray-900 mb-2">{t('Paiement réussi')}</h2>
                <p className="text-sm text-gray-500 mb-6">{t('Votre sponsor est maintenant actif. Merci !')}</p>
                <button
                  type="button"
                  onClick={() => {
                    setShowPaymentModal(false);
                    void fetchCarSponsor();
                  }}
                  className="w-full py-3 bg-gradient-to-r from-green-500 to-emerald-500 text-white rounded-xl font-semibold"
                >
                  {t('Fermer')}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
