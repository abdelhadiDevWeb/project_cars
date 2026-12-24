'use client';

import { getApiUrl, safeJsonResponse } from "../../../utils/api";
import Image from "next/image";
import Link from "next/link";
import { useState, useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import { useUser } from "../../../contexts/UserContext";
import { useLanguage } from "../../../contexts/LanguageContext";
import { useT } from "../../../utils/i18n";

interface Workshop {
  _id: string;
  id?: string;
  name: string;
  email: string;
  phone: string;
  adr: string;
  status: boolean;
  verfie?: boolean;
  certifie?: boolean;
  type?: string; // 'mechanic', 'paint_vehicle', or 'mechanic_paint_inspector'
  price_visit_mec?: number | null;
  price_visit_paint?: number | null;
}

const getWorkshopTypeLabel = (t: (key: string) => string, type?: string) => {
  switch (type) {
    case 'mechanic':
      return t('Mécanicien');
    case 'paint_vehicle':
      return t('Peinture véhicule');
    case 'mechanic_paint_inspector':
      return t('Mécanicien & Peinture Inspecteur');
    default:
      return type ? type : t('Atelier');
  }
};

interface Rate {
  _id: string;
  id?: string;
  id_rater: {
    _id: string;
    firstName: string;
    lastName: string;
  };
  message: string | null;
  star: number;
  createdAt: string;
}

export default function WorkshopDetailsPage() {
  const params = useParams();
  const router = useRouter();
  const workshopId = params.id as string;
  const { user, token, userType } = useUser();
  const { language } = useLanguage();
  const t = useT();
  const [workshop, setWorkshop] = useState<Workshop | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [rates, setRates] = useState<Rate[]>([]);
  const [averageRating, setAverageRating] = useState(0);
  const [totalRatings, setTotalRatings] = useState(0);
  const [loadingRates, setLoadingRates] = useState(true);
  const [canRate, setCanRate] = useState(false);
  const [userRate, setUserRate] = useState<Rate | null>(null);
  const [showRateModal, setShowRateModal] = useState(false);
  const [ratingStar, setRatingStar] = useState(0);
  const [ratingMessage, setRatingMessage] = useState('');
  const [isSubmittingRate, setIsSubmittingRate] = useState(false);

  useEffect(() => {
    const fetchWorkshop = async () => {
      try {
        setLoading(true);
        setError('');

        // Fetch workshop data
        const workshopRes = await fetch(getApiUrl(`/api/workshop/${workshopId}`));
        
        if (!workshopRes.ok) {
          setError(t("Atelier non trouvé"));
          setLoading(false);
          return;
        }

        const workshopData = await safeJsonResponse(workshopRes);
        if (workshopData.ok && workshopData.workshop) {
          setWorkshop(workshopData.workshop);
        }
      } catch (error) {
        console.error('Error fetching workshop:', error);
        setError(t("Erreur de connexion. Veuillez réessayer."));
      } finally {
        setLoading(false);
      }
    };

    if (workshopId) {
      fetchWorkshop();
    }
  }, [workshopId]);

  // Fetch rates for this workshop
  useEffect(() => {
    const fetchRates = async () => {
      try {
        setLoadingRates(true);
        const res = await fetch(getApiUrl(`/api/rate/workshop/${workshopId}`));
        
        if (res.ok) {
          const data = await safeJsonResponse(res);
          if (data.ok) {
            setRates(data.rates || []);
            setAverageRating(data.averageRating || 0);
            setTotalRatings(data.totalRatings || 0);
          }
        }
      } catch (error) {
        console.error('Error fetching rates:', error);
      } finally {
        setLoadingRates(false);
      }
    };

    if (workshopId) {
      fetchRates();
    }
  }, [workshopId]);

  // Check if user can rate this workshop
  useEffect(() => {
    const checkCanRate = async () => {
      if (!user || !token || userType !== 'user') {
        setCanRate(false);
        return;
      }

      try {
        const res = await fetch(getApiUrl(`/api/rate/workshop/${workshopId}/can-rate`), {
          headers: {
            'Authorization': `Bearer ${token}`,
          },
        });
        
        if (res.ok) {
          const data = await safeJsonResponse(res);
          if (data.ok) {
            setCanRate(data.canRate || false);
          }
        }
      } catch (error) {
        console.error('Error checking if can rate:', error);
      }
    };

    // Fetch user's existing rate
    const fetchUserRate = async () => {
      if (!user || !token || userType !== 'user') {
        return;
      }

      try {
        const res = await fetch(getApiUrl(`/api/rate/workshop/${workshopId}/my-rate`), {
          headers: {
            'Authorization': `Bearer ${token}`,
          },
        });
        
        if (res.ok) {
          const data = await safeJsonResponse(res);
          if (data.ok && data.rate) {
            setUserRate(data.rate);
            setRatingStar(data.rate.star);
            setRatingMessage(data.rate.message || '');
          }
        }
      } catch (error) {
        console.error('Error fetching user rate:', error);
      }
    };

    if (workshopId && user && token && userType === 'user') {
      checkCanRate();
      fetchUserRate();
    }
  }, [workshopId, user, token, userType]);

  const handleSubmitRate = async () => {
    if (!ratingStar || ratingStar < 1 || ratingStar > 5) {
      alert(t('Veuillez sélectionner une note entre 1 et 5 étoiles'));
      return;
    }

    try {
      setIsSubmittingRate(true);
      const res = await fetch(getApiUrl('/api/rate'), {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          target: workshopId,
          targetType: 'Workshop',
          star: ratingStar,
          message: ratingMessage.trim() || null,
        }),
      });

      if (res.ok) {
        const data = await safeJsonResponse(res);
        if (data.ok) {
          alert(userRate ? t('Note mise à jour avec succès') : t('Note ajoutée avec succès'));
          setShowRateModal(false);
          // Refresh rates
          const ratesRes = await fetch(getApiUrl(`/api/rate/workshop/${workshopId}`));
          if (ratesRes.ok) {
            const ratesData = await safeJsonResponse(ratesRes);
            if (ratesData.ok) {
              setRates(ratesData.rates || []);
              setAverageRating(ratesData.averageRating || 0);
              setTotalRatings(ratesData.totalRatings || 0);
            }
          }
          // Refresh user rate
          const userRateRes = await fetch(getApiUrl(`/api/rate/workshop/${workshopId}/my-rate`), {
            headers: {
              'Authorization': `Bearer ${token}`,
            },
          });
          if (userRateRes.ok) {
            const userRateData = await safeJsonResponse(userRateRes);
            if (userRateData.ok && userRateData.rate) {
              setUserRate(userRateData.rate);
            }
          }
        }
      } else {
        const data = await safeJsonResponse(res);
        alert(data.message || t("Erreur lors de l'envoi de la note"));
      }
    } catch (error) {
      console.error('Error submitting rate:', error);
      alert(t("Erreur lors de l'envoi de la note"));
    } finally {
      setIsSubmittingRate(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="text-center">
          <div className="spinner mx-auto"></div>
          <p className="mt-4 text-slate-600 font-medium">{t('Chargement...')}</p>
        </div>
      </div>
    );
  }

  if (error || !workshop) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="card p-8 text-center max-w-md w-full">
          <p className="text-red-600 font-medium mb-4">{error || t("Atelier non trouvé")}</p>
          <Link href="/" className="btn-primary">
            {t("Retour à l'accueil")}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <div className="page-container py-8 sm:py-12">
        <div className="max-w-4xl mx-auto">
          {/* Header */}
          <div className="card p-5 sm:p-6 mb-6">
            <div className="flex flex-col md:flex-row items-center md:items-start gap-6">
              {/* Avatar */}
              <div className="relative flex-shrink-0">
                <div className="w-20 h-20 bg-teal-600 rounded-xl flex items-center justify-center text-white font-semibold text-2xl">
                  {workshop.name.substring(0, 2).toUpperCase()}
                </div>
                {workshop.certifie && (
                  <div className="absolute -bottom-1 -right-1 w-7 h-7 bg-emerald-600 rounded-full border-2 border-white flex items-center justify-center shadow-sm">
                    <svg className="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                    </svg>
                  </div>
                )}
              </div>

              {/* Info */}
              <div className="flex-1 text-center md:text-left">
                <div className="flex flex-wrap items-center justify-center md:justify-start gap-3 mb-2">
                  <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 font-[var(--font-poppins)]">
                    {workshop.name}
                  </h1>
                  {workshop.certifie && (
                    <span className="badge-success">
                      <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                      </svg>
                      {t('Certifié')}
                    </span>
                  )}
                </div>
                <p className="text-slate-600 text-sm sm:text-base mb-4">{workshop.email}</p>
                <div className="flex flex-wrap items-center justify-center md:justify-start gap-2">
                  {workshop.status ? (
                    <span className="badge-success">
                      {t('Atelier actif')}
                    </span>
                  ) : (
                    <span className="badge-warning">
                      {t('Atelier en attente')}
                    </span>
                  )}
                  {workshop.type && (
                    <span className="inline-flex items-center rounded-md bg-teal-50 px-2.5 py-0.5 text-xs font-semibold text-teal-700 ring-1 ring-inset ring-teal-600/20">
                      {getWorkshopTypeLabel(t, workshop.type)}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Details */}
          <div className="grid md:grid-cols-2 gap-6">
            {/* Contact Info */}
            <div className="card p-5 sm:p-6">
              <h2 className="text-lg font-semibold tracking-tight text-slate-900 mb-4 font-[var(--font-poppins)]">{t('Informations de contact')}</h2>
              <div className="space-y-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-teal-50 text-teal-600 rounded-lg flex items-center justify-center shrink-0">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
                    </svg>
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-slate-500">{t('Téléphone')}</p>
                    <a href={`tel:${workshop.phone}`} className="text-sm text-slate-900 font-semibold hover:text-teal-600 transition-colors">
                      {workshop.phone}
                    </a>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-teal-50 text-teal-600 rounded-lg flex items-center justify-center shrink-0">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                    </svg>
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-slate-500">{t('Email')}</p>
                    <a href={`mailto:${workshop.email}`} className="text-sm text-slate-900 font-semibold hover:text-teal-600 transition-colors truncate block">
                      {workshop.email}
                    </a>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-teal-50 text-teal-600 rounded-lg flex items-center justify-center shrink-0">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                    </svg>
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-slate-500">{t('Adresse')}</p>
                    <p className="text-sm text-slate-900 font-semibold">{workshop.adr}</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Pricing */}
            <div className="card p-5 sm:p-6">
              <h2 className="text-lg font-semibold tracking-tight text-slate-900 mb-4 font-[var(--font-poppins)]">{t('Tarifs de visite')}</h2>
              <div className="space-y-4">
                {workshop.price_visit_mec && workshop.price_visit_mec > 0 && (
                  <div className="p-4 bg-slate-50 rounded-xl border border-slate-200">
                    <p className="text-sm text-slate-600 mb-1">{t('Prix de visite mécanique')}</p>
                    <p className="text-2xl font-semibold text-teal-700">{workshop.price_visit_mec.toLocaleString()} DA</p>
                  </div>
                )}
                {workshop.price_visit_paint && workshop.price_visit_paint > 0 && (
                  <div className="p-4 bg-slate-50 rounded-xl border border-slate-200">
                    <p className="text-sm text-slate-600 mb-1">{t('Prix de visite peinture')}</p>
                    <p className="text-2xl font-semibold text-teal-700">{workshop.price_visit_paint.toLocaleString()} DA</p>
                  </div>
                )}
                {(!workshop.price_visit_mec || workshop.price_visit_mec <= 0) && (!workshop.price_visit_paint || workshop.price_visit_paint <= 0) && (
                  <p className="text-slate-500 text-center py-4 text-sm">{t('Aucun tarif disponible')}</p>
                )}
              </div>
            </div>
          </div>

          {/* Ratings Section */}
          <div className="card p-5 sm:p-6 mt-6">
            <div className="flex items-center justify-between gap-4 mb-6">
              <h2 className="text-lg font-semibold tracking-tight text-slate-900 font-[var(--font-poppins)]">{t('Avis et notes')}</h2>
              {canRate && (
                <button
                  onClick={() => {
                    if (userRate) {
                      setRatingStar(userRate.star);
                      setRatingMessage(userRate.message || '');
                    } else {
                      setRatingStar(0);
                      setRatingMessage('');
                    }
                    setShowRateModal(true);
                  }}
                  className="btn-primary"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z" />
                  </svg>
                  {userRate ? t('Modifier ma note') : t('Noter cet atelier')}
                </button>
              )}
            </div>

            {/* Average Rating */}
            {loadingRates ? (
              <div className="text-center py-8">
                <div className="spinner mx-auto"></div>
              </div>
            ) : totalRatings > 0 ? (
              <>
                <div className="flex items-center gap-4 mb-6 p-4 bg-slate-50 rounded-xl border border-slate-200">
                  <div className="text-center">
                    <div className="text-3xl font-semibold text-slate-900">{averageRating.toFixed(1)}</div>
                    <div className="flex items-center gap-1 mt-1">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <svg
                          key={star}
                          className={`w-5 h-5 ${star <= Math.round(averageRating) ? 'text-amber-400' : 'text-slate-300'}`}
                          fill="currentColor"
                          viewBox="0 0 20 20"
                        >
                          <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.363 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.363-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                        </svg>
                      ))}
                    </div>
                    <div className="text-xs text-slate-500 mt-1">{totalRatings} {t('avis')}</div>
                  </div>
                </div>

                {/* Ratings List */}
                <div className="space-y-4">
                  {rates.map((rate) => (
                    <div key={rate._id || rate.id} className="p-4 bg-slate-50 rounded-xl border border-slate-200">
                      <div className="flex items-start justify-between mb-2">
                        <div>
                          <p className="font-semibold text-slate-900 text-sm">
                            {rate.id_rater?.firstName} {rate.id_rater?.lastName}
                          </p>
                          <div className="flex items-center gap-1 mt-1">
                            {[1, 2, 3, 4, 5].map((star) => (
                              <svg
                                key={star}
                                className={`w-4 h-4 ${star <= rate.star ? 'text-amber-400' : 'text-slate-300'}`}
                                fill="currentColor"
                                viewBox="0 0 20 20"
                              >
                                <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.363 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.363-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                              </svg>
                            ))}
                          </div>
                        </div>
                        <span className="text-xs text-slate-500">
                          {new Date(rate.createdAt).toLocaleDateString('fr-FR')}
                        </span>
                      </div>
                      {rate.message && (
                        <p className="text-sm text-slate-700 mt-2">{rate.message}</p>
                      )}
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <div className="text-center py-8">
                <svg className="w-12 h-12 text-slate-300 mx-auto mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z" />
                </svg>
                <p className="text-sm text-slate-600">{t('Aucun avis pour le moment')}</p>
                {canRate && (
                  <p className="text-sm text-slate-500 mt-1">{t('Soyez le premier à noter cet atelier !')}</p>
                )}
              </div>
            )}
          </div>

          {/* Rate Modal */}
          {showRateModal && (
            <>
              <div
                className="fixed inset-0 bg-slate-900/40 z-50"
                onClick={() => setShowRateModal(false)}
              ></div>
              <div className="fixed inset-0 flex items-center justify-center z-50 p-4">
                <div className="bg-white rounded-2xl shadow-xl max-w-md w-full border border-slate-200">
                  <div className="px-6 py-4 border-b border-slate-200">
                    <div className="flex items-center justify-between">
                      <h2 className="text-lg font-semibold tracking-tight text-slate-900 font-[var(--font-poppins)]">
                        {userRate ? t('Modifier votre note') : t('Noter cet atelier')}
                      </h2>
                      <button
                        onClick={() => setShowRateModal(false)}
                        className="icon-btn"
                      >
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                        </svg>
                      </button>
                    </div>
                  </div>

                  <div className="p-6">
                    <div className="mb-4">
                      <label className="label mb-3">
                        {t('Votre note (1-5 étoiles)')}
                      </label>
                      <div className="flex items-center gap-2">
                        {[1, 2, 3, 4, 5].map((star) => (
                          <button
                            key={star}
                            type="button"
                            onClick={() => setRatingStar(star)}
                            className={`w-10 h-10 transition-colors ${
                              star <= ratingStar
                                ? 'text-amber-400'
                                : 'text-slate-300 hover:text-amber-300'
                            }`}
                          >
                            <svg className="w-full h-full" fill="currentColor" viewBox="0 0 20 20">
                              <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.363 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.363-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                            </svg>
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="mb-5">
                      <label className="label">
                        {t('Votre avis (optionnel)')}
                      </label>
                      <textarea
                        value={ratingMessage}
                        onChange={(e) => setRatingMessage(e.target.value)}
                        placeholder={t('Partagez votre expérience avec cet atelier...')}
                        className="input resize-none"
                        rows={4}
                        maxLength={500}
                      />
                      <p className="text-xs text-slate-500 mt-1">
                        {ratingMessage.length}/500 {t('caractères')}
                      </p>
                    </div>

                    <div className="flex gap-3">
                      <button
                        onClick={handleSubmitRate}
                        disabled={isSubmittingRate || ratingStar === 0}
                        className="btn-primary flex-1"
                      >
                        {isSubmittingRate ? t('Envoi...') : userRate ? t('Mettre à jour') : t('Envoyer')}
                      </button>
                      <button
                        onClick={() => setShowRateModal(false)}
                        className="btn-secondary"
                      >
                        {t('Annuler')}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </>
          )}

          {/* Back Button */}
          <div className="mt-8 text-center">
            <button
              onClick={() => router.back()}
              className="btn-secondary"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
              </svg>
              {t('Retour')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
