'use client';

import { getApiUrl, safeJsonResponse } from "../../../utils/api";
import Image from "next/image";
import Link from "next/link";
import { useState, useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import { getImageUrl } from "../../../utils/backend";
import { useUser } from "../../../contexts/UserContext";
import { useT } from "../../../utils/i18n";

interface User {
  _id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  status: boolean;
  role?: string;
  certifie?: boolean;
}

interface UserImage {
  image: string;
}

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

interface SellerCar {
  _id: string;
  id?: string;
  brand: string;
  model: string;
  year: number;
  km: number;
  price: number;
  status: string;
  images: string[];
}

export default function UserDetailsPage() {
  const params = useParams();
  const router = useRouter();
  const userId = params.id as string;
  const { user: currentUser, token, userType } = useUser();
  const t = useT();
  const [user, setUser] = useState<User | null>(null);
  const [profileImage, setProfileImage] = useState<string | null>(null);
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
  const [userCars, setUserCars] = useState<SellerCar[]>([]);
  const [loadingUserCars, setLoadingUserCars] = useState(true);

  useEffect(() => {
    const fetchUser = async () => {
      try {
        setLoading(true);
        setError('');

        // Fetch user data
        const userRes = await fetch(getApiUrl(`/api/auth/user/${userId}`));
        
        if (!userRes.ok) {
          setError(t("Utilisateur non trouvé"));
          setLoading(false);
          return;
        }

        const userData = await safeJsonResponse(userRes);
        if (userData.ok && userData.user) {
          setUser(userData.user);
        }

        // Fetch profile image
        const imageRes = await fetch(getApiUrl(`/api/user-image/${userId}`));
        if (imageRes.ok) {
          const imageData = await safeJsonResponse(imageRes);
          if (imageData.ok && imageData.userImage) {
            setProfileImage(imageData.userImage.image);
          }
        }
      } catch (error) {
        console.error('Error fetching user:', error);
        setError(t("Erreur de connexion. Veuillez réessayer."));
      } finally {
        setLoading(false);
      }
    };

    if (userId) {
      fetchUser();
    }
  }, [userId]);

  // Fetch rates for this user
  useEffect(() => {
    const fetchRates = async () => {
      try {
        setLoadingRates(true);
        const res = await fetch(getApiUrl(`/api/rate/user/${userId}`));
        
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

    if (userId) {
      fetchRates();
    }
  }, [userId]);

  useEffect(() => {
    const normalizeCars = (cars: SellerCar[]) =>
      cars.map((car) => ({
        ...car,
        _id: String(car._id || car.id || ''),
        id: String(car._id || car.id || ''),
      }));

    const fetchUserCars = async () => {
      try {
        setLoadingUserCars(true);

        // Dedicated endpoint (newer backends)
        let res = await fetch(getApiUrl(`/api/car/by-owner/${userId}`));
        let data = await safeJsonResponse(res);
        if (res.ok && data?.ok && Array.isArray(data.cars)) {
          setUserCars(normalizeCars(data.cars));
          return;
        }

        // Filter by owner on /active (works on production API today)
        res = await fetch(getApiUrl(`/api/car/active?ownerId=${encodeURIComponent(userId)}`));
        data = await safeJsonResponse(res);
        if (res.ok && data?.ok && Array.isArray(data.cars)) {
          setUserCars(normalizeCars(data.cars));
          return;
        }

        // Last resort: fetch all active listings and filter client-side
        res = await fetch(getApiUrl('/api/car/active'));
        data = await safeJsonResponse(res);
        if (res.ok && data?.ok && Array.isArray(data.cars)) {
          const filtered = data.cars.filter((car: SellerCar & { owner?: { _id?: string; id?: string } | string }) => {
            const ownerRef = car.owner;
            const ownerRefId =
              typeof ownerRef === 'object' && ownerRef !== null
                ? ownerRef._id || ownerRef.id
                : ownerRef;
            return String(ownerRefId) === String(userId);
          });
          setUserCars(normalizeCars(filtered));
        } else {
          setUserCars([]);
        }
      } catch (error) {
        console.error('Error fetching user cars:', error);
        setUserCars([]);
      } finally {
        setLoadingUserCars(false);
      }
    };

    if (userId) {
      fetchUserCars();
    }
  }, [userId]);

  // Check if user can rate this seller
  useEffect(() => {
    const checkCanRate = async () => {
      if (!currentUser || !token || userType !== 'user' || userId === currentUser.id) {
        setCanRate(false);
        return;
      }

      try {
        const res = await fetch(getApiUrl(`/api/rate/user/${userId}/can-rate`), {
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
      if (!currentUser || !token || userType !== 'user' || userId === currentUser.id) {
        return;
      }

      try {
        const res = await fetch(getApiUrl(`/api/rate/user/${userId}/my-rate`), {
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

    if (userId && currentUser && token && userType === 'user') {
      checkCanRate();
      fetchUserRate();
    }
  }, [userId, currentUser, token, userType]);

  const handleSubmitRate = async () => {
    if (!ratingStar || ratingStar < 1 || ratingStar > 5) {
      alert(t('Veuillez sélectionner une note entre 1 et 5 étoiles'));
      return;
    }

    if (!token) {
      alert(t('Vous devez être connecté pour noter'));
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
          target: userId,
          targetType: 'User',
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
          const ratesRes = await fetch(getApiUrl(`/api/rate/user/${userId}`));
          if (ratesRes.ok) {
            const ratesData = await safeJsonResponse(ratesRes);
            if (ratesData.ok) {
              setRates(ratesData.rates || []);
              setAverageRating(ratesData.averageRating || 0);
              setTotalRatings(ratesData.totalRatings || 0);
            }
          }
          // Refresh user rate
          const userRateRes = await fetch(getApiUrl(`/api/rate/user/${userId}/my-rate`), {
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

  const getCarStatusBadge = (status: string) => {
    if (status === 'actif') {
      return { label: t('Certifié'), className: 'badge-success' };
    }
    if (status === 'en_attente') {
      return { label: t('En attente'), className: 'badge-warning' };
    }
    return { label: t('Non certifié'), className: 'badge-neutral' };
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="text-center">
          <div className="spinner mx-auto"></div>
          <p className="mt-4 text-sm text-slate-500">{t('Chargement...')}</p>
        </div>
      </div>
    );
  }

  if (error || !user) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center px-4">
        <div className="card p-8 text-center max-w-md w-full">
          <p className="text-red-600 mb-4">{error || t("Utilisateur non trouvé")}</p>
          <Link href="/" className="btn-primary">
            {t("Retour à l'accueil")}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 py-10">
      <div className="container mx-auto px-4 lg:px-8">
        <div className="max-w-4xl mx-auto">
          <button
            onClick={() => router.back()}
            className="btn-ghost -ms-3 mb-4 px-3 py-2"
          >
            ← {t('Retour')}
          </button>

          <div className="card p-6 sm:p-8">
            <div className="flex flex-col md:flex-row items-center md:items-start gap-6 mb-8">
              {profileImage ? (
                <div className="relative w-28 h-28 rounded-full overflow-hidden ring-1 ring-slate-200 shrink-0">
                  <Image
                    src={getImageUrl(profileImage) || '/images/default-avatar.png'}
                    alt={`${user.firstName} ${user.lastName}`}
                    fill
                    className="object-cover"
                    unoptimized
                  />
                </div>
              ) : (
                <div className="w-28 h-28 shrink-0 bg-teal-600 rounded-full flex items-center justify-center text-white font-semibold text-3xl">
                  {user.firstName?.[0] || 'U'}{user.lastName?.[0] || ''}
                </div>
              )}
              
              <div className="flex-1 text-center md:text-left">
                <div className="flex flex-wrap items-center justify-center md:justify-start gap-2 mb-1">
                  <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 font-[var(--font-poppins)]">
                    {user.firstName} {user.lastName}
                  </h1>
                  {user.certifie && (
                    <span className="badge-success">
                      <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                      </svg>
                      {t('Certifié')}
                    </span>
                  )}
                </div>
                <p className="text-slate-500 mb-4">{user.email}</p>
                <div className="flex items-center justify-center md:justify-start gap-2">
                  {user.status ? (
                    <span className="badge-success">
                      {t('Compte vérifié')}
                    </span>
                  ) : (
                    <span className="badge-warning">
                      {t('Compte en attente')}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="border-t border-slate-200 pt-6">
              <h2 className="text-lg font-semibold tracking-tight text-slate-900 font-[var(--font-poppins)] mb-4">
                {t('Informations de contact')}
              </h2>
              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  <svg className="w-5 h-5 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
                  </svg>
                  <span className="text-sm text-slate-700">{user.phone}</span>
                </div>
                <div className="flex items-center gap-3">
                  <svg className="w-5 h-5 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                  </svg>
                  <span className="text-sm text-slate-700 break-all">{user.email}</span>
                </div>
              </div>
            </div>

            {/* Ratings Section */}
            <div className="border-t border-slate-200 pt-6 mt-6">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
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
                    className="btn-primary px-4 py-2"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z" />
                    </svg>
                    {userRate ? t('Modifier ma note') : t('Noter ce vendeur')}
                  </button>
                )}
              </div>

              {/* Average Rating */}
              {loadingRates ? (
                <div className="text-center py-8">
                  <div className="spinner h-8 w-8 mx-auto"></div>
                </div>
              ) : totalRatings > 0 ? (
                <>
                  <div className="flex items-center gap-4 mb-6 p-4 bg-slate-50 rounded-xl border border-slate-200">
                    <div className="text-center">
                      <div className="text-3xl font-semibold tracking-tight text-slate-900">{averageRating.toFixed(1)}</div>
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
                      <div className="text-sm text-slate-500 mt-1">{totalRatings} {t('avis')}</div>
                    </div>
                  </div>

                  {/* Ratings List */}
                  <div className="space-y-3">
                    {rates.map((rate) => (
                      <div key={rate._id || rate.id} className="p-4 bg-white rounded-xl border border-slate-200">
                        <div className="flex items-start justify-between gap-3 mb-2">
                          <div>
                            <p className="font-medium text-slate-900">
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
                          <span className="text-xs text-slate-400 whitespace-nowrap">
                            {new Date(rate.createdAt).toLocaleDateString('fr-FR')}
                          </span>
                        </div>
                        {rate.message && (
                          <p className="text-sm text-slate-600 leading-relaxed mt-2">{rate.message}</p>
                        )}
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <div className="text-center py-8 rounded-xl border border-dashed border-slate-200 bg-slate-50">
                  <svg className="w-10 h-10 text-slate-300 mx-auto mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z" />
                  </svg>
                  <p className="text-sm text-slate-600">{t('Aucun avis pour le moment')}</p>
                  {canRate && (
                    <p className="text-sm text-slate-500 mt-1">{t('Soyez le premier à noter ce vendeur !')}</p>
                  )}
                </div>
              )}
            </div>

            {/* Seller listings */}
            <div className="border-t border-slate-200 pt-6 mt-6">
              <h2 className="text-lg font-semibold tracking-tight text-slate-900 font-[var(--font-poppins)] mb-5">
                {t('Annonces de ce vendeur')}
              </h2>

              {loadingUserCars ? (
                <div className="text-center py-8">
                  <div className="spinner h-8 w-8 mx-auto"></div>
                </div>
              ) : userCars.length > 0 ? (
                <div className="grid sm:grid-cols-2 gap-5">
                  {userCars.map((car) => {
                    const carId = car._id || car.id;
                    const imgUrl = car.images?.[0] ? getImageUrl(car.images[0]) : null;
                    const statusBadge = getCarStatusBadge(car.status);
                    return (
                      <Link
                        key={carId}
                        href={`/cars/${carId}`}
                        className="card-hover group overflow-hidden flex flex-col"
                      >
                        <div className="relative aspect-[16/10] overflow-hidden bg-slate-100">
                          {imgUrl ? (
                            <Image
                              src={imgUrl}
                              alt={`${car.brand} ${car.model}`}
                              fill
                              className="object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                              unoptimized
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center bg-slate-100">
                              <svg className="h-12 w-12 text-slate-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                              </svg>
                            </div>
                          )}
                          <div className="absolute bottom-3 right-3 rounded-md bg-white/95 px-2 py-0.5 text-xs font-semibold text-slate-700 shadow-sm ring-1 ring-inset ring-slate-200">
                            {car.year}
                          </div>
                          <div className={`absolute top-3 left-3 bg-white/95 shadow-sm ${statusBadge.className}`}>
                            {statusBadge.label}
                          </div>
                        </div>
                        <div className="p-4 sm:p-5">
                          <h3 className="truncate text-base sm:text-lg font-semibold text-slate-900 group-hover:text-teal-700 transition-colors">
                            {car.brand} {car.model}
                          </h3>
                          <div className="mt-2 flex items-center justify-between gap-2 text-sm text-slate-500">
                            <span>{car.km.toLocaleString()} km</span>
                            <span className="text-base font-semibold text-teal-700 whitespace-nowrap">
                              {car.price.toLocaleString()} {t('DA')}
                            </span>
                          </div>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 py-8 text-center">
                  <svg className="mx-auto mb-3 h-10 w-10 text-slate-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 17a2 2 0 11-4 0 2 2 0 014 0zM19 17a2 2 0 11-4 0 2 2 0 014 0z" />
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16V6a1 1 0 00-1-1H4a1 1 0 00-1 1v10m9 0H6m7 0h5l1.5 4h-6.5" />
                  </svg>
                  <p className="text-sm text-slate-600">{t('Aucune annonce active pour ce vendeur')}</p>
                </div>
              )}
            </div>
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
                        {userRate ? t('Modifier votre note') : t('Noter ce vendeur')}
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
                      <div className="flex items-center gap-1">
                        {[1, 2, 3, 4, 5].map((star) => (
                          <button
                            key={star}
                            type="button"
                            onClick={() => setRatingStar(star)}
                            className={`w-10 h-10 rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 ${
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

                    <div className="mb-4">
                      <label className="label">
                        {t('Votre avis (optionnel)')}
                      </label>
                      <textarea
                        value={ratingMessage}
                        onChange={(e) => setRatingMessage(e.target.value)}
                        placeholder={t('Partagez votre expérience avec ce vendeur...')}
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
        </div>
      </div>
    </div>
  );
}
