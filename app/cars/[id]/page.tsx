'use client';

import { getApiUrl, safeJsonResponse } from "../../../utils/api";
import Image from "next/image";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState, useEffect, Suspense } from "react";
import { getImageUrl, prefetchImageUrls } from "../../../utils/backend";
import ChatModal from "../../../components/ChatModal";
import CarSponsorPanel from "../../../components/CarSponsorPanel";
import ImageLightbox from "../../../components/ImageLightbox";
import CarGalleryImage from "../../../components/CarGalleryImage";
import { useUser } from "../../../contexts/UserContext";
import { useLanguage } from "../../../contexts/LanguageContext";
import { useT } from "../../../utils/i18n";
import QRCode from "react-qr-code";

interface Car {
  _id: string;
  brand: string;
  model: string;
  year: number;
  km: number;
  price: number;
  status: 'no_proccess' | 'en_attente' | 'actif' | 'sold';
  images: string[];
  vin?: string;
  vinRemark?: string;
  color?: string;
  ports?: number;
  boite?: 'manuelle' | 'auto' | 'semi-auto';
  type_gaz?: 'diesel' | 'gaz' | 'essence' | 'electrique';
  type_enegine?: string;
  description?: string;
  accident?: boolean;
  usedby?: string;
  qr?: string;
  locationLat?: number | null;
  locationLng?: number | null;
  locationCommune?: string | null;
  locationWilaya?: string | null;
  locationDaira?: string | null;
  locationFormattedAddress?: string | null;
  owner: {
    _id: string;
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
    certifie?: boolean;
  } | string;
  createdAt?: string;
  updatedAt?: string;
}

export default function CarDetailsPage() {
  const params = useParams();
  const router = useRouter();
  const carId = params?.id as string;
  const [car, setCar] = useState<Car | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedImage, setSelectedImage] = useState(0);
  const [showContact, setShowContact] = useState(false);
  const [isOwner, setIsOwner] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editFormData, setEditFormData] = useState({
    brand: '',
    model: '',
    year: '',
    km: '',
    price: '',
  });
  const [isUpdating, setIsUpdating] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [carAppointments, setCarAppointments] = useState<any[]>([]);
  const [showChatModal, setShowChatModal] = useState(false);
  const [lightbox, setLightbox] = useState<{ open: boolean; images: string[]; index: number }>({
    open: false,
    images: [],
    index: 0,
  });
  const [ownerImage, setOwnerImage] = useState<string | null>(null);
  const [workshopImages, setWorkshopImages] = useState<Record<string, string>>({});
  const { user, isAuthenticated } = useUser();
  const { language } = useLanguage();
  const t = useT();

  // Fetch car data — show images as soon as the car payload arrives.
  useEffect(() => {
    const fetchCar = async () => {
      try {
        setLoading(true);
        setError('');
        const res = await fetch(getApiUrl(`/api/car/${carId}`));

        const contentType = res.headers.get("content-type");
        if (!contentType || !contentType.includes("application/json")) {
          const text = await res.text();
          console.error("Non-JSON response:", text.substring(0, 200));
          setError(t("Erreur serveur: réponse invalide"));
          setLoading(false);
          return;
        }

        const data = await safeJsonResponse(res);

        if (!res.ok || !data?.car) {
          setError(data?.message || t("Voiture non trouvée"));
          setLoading(false);
          return;
        }

        setCar(data.car);
        setLoading(false);

        const token = localStorage.getItem('token');
        if (token && data.car.owner) {
          try {
            const payload = JSON.parse(atob(token.split('.')[1]));
            const userId = payload.id || payload.userId;
            const ownerId =
              typeof data.car.owner === 'string' ? data.car.owner : data.car.owner._id;
            const userIsOwner = userId === ownerId;
            setIsOwner(userIsOwner);
            if (userIsOwner) {
              setEditFormData({
                brand: data.car.brand,
                model: data.car.model,
                year: data.car.year.toString(),
                km: data.car.km.toString(),
                price: data.car.price.toString(),
              });
            }
          } catch (err) {
            console.error('Error checking ownership:', err);
          }
        }
      } catch (error) {
        console.error('Error fetching car:', error);
        setError(t("Erreur de connexion. Veuillez réessayer."));
        setLoading(false);
      }
    };

    if (carId) {
      fetchCar();
    }
  }, [carId, t]);

  // Preload gallery images immediately when car data is available.
  useEffect(() => {
    if (!car?.images?.length) return;
    prefetchImageUrls(car.images, true);
  }, [car]);

  // Secondary data (appointments, avatars) — must not block the main image.
  useEffect(() => {
    if (!carId || !car) return;

    let cancelled = false;

    const loadSecondary = async () => {
      try {
        const appointmentsRes = await fetch(getApiUrl(`/api/rdv-workshop/car/${carId}`));
        if (cancelled || !appointmentsRes.ok) return;

        const appointmentsData = await safeJsonResponse(appointmentsRes);
        if (!appointmentsData?.ok || !appointmentsData.appointments) return;

        setCarAppointments(appointmentsData.appointments);

        const workshopIds = appointmentsData.appointments
          .map((apt: { id_workshop?: { _id?: string; id?: string } }) => apt.id_workshop?._id || apt.id_workshop?.id)
          .filter(Boolean);

        const workshopImagesMap: Record<string, string> = {};
        await Promise.all(
          workshopIds.map(async (workshopId: string) => {
            try {
              const imgRes = await fetch(getApiUrl(`/api/user-image/${workshopId}`));
              if (!imgRes.ok) return;
              const imgData = await safeJsonResponse(imgRes);
              if (imgData?.ok && imgData.userImage?.image) {
                workshopImagesMap[workshopId] = imgData.userImage.image;
              }
            } catch (error) {
              console.error(`Error fetching image for workshop ${workshopId}:`, error);
            }
          }),
        );
        if (!cancelled) setWorkshopImages(workshopImagesMap);
      } catch (error) {
        console.error('Error fetching appointments:', error);
      }

      const ownerId = typeof car.owner === 'string' ? car.owner : car.owner?._id;
      if (!ownerId || cancelled) return;

      try {
        const imageRes = await fetch(getApiUrl(`/api/user-image/${ownerId}`));
        if (!imageRes.ok) return;
        const imageData = await safeJsonResponse(imageRes);
        if (!cancelled && imageData?.ok && imageData.userImage?.image) {
          setOwnerImage(imageData.userImage.image);
        }
      } catch (error) {
        console.error('Error fetching owner image:', error);
      }
    };

    void loadSecondary();
    return () => {
      cancelled = true;
    };
  }, [carId, car]);

  const handleEditChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setEditFormData({
      ...editFormData,
      [e.target.name]: e.target.value,
    });
  };

  const handleUpdate = async () => {
    if (!car) return;
    
    setIsUpdating(true);
    setError('');

    try {
      const token = localStorage.getItem('token');
      if (!token) {
        setError(t("Vous devez être connecté pour modifier cette voiture"));
        setIsUpdating(false);
        return;
      }

      const res = await fetch(getApiUrl(`/api/car/update/${car._id}`), {
        method: "PUT",
        headers: {
          "Authorization": `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          brand: editFormData.brand,
          model: editFormData.model,
          year: parseInt(editFormData.year),
          km: parseInt(editFormData.km),
          price: parseFloat(editFormData.price),
        }),
      });

      // Check if response is JSON
      const contentType = res.headers.get("content-type");
      if (!contentType || !contentType.includes("application/json")) {
        const text = await res.text();
        console.error("Non-JSON response:", text.substring(0, 200));
        setError(t("Erreur serveur: réponse invalide"));
        setIsUpdating(false);
        return;
      }

      const data = await safeJsonResponse(res);
      if (!res.ok) {
        setError(data?.message || t("Erreur lors de la mise à jour"));
        setIsUpdating(false);
        return;
      }

      // Update local state
      setCar({ ...car, ...data.car });
      setEditing(false);
      setIsUpdating(false);
    } catch (error) {
      console.error('Error updating car:', error);
      setError(t("Erreur de connexion. Veuillez réessayer."));
      setIsUpdating(false);
    }
  };

  const handleDelete = async () => {
    if (!car) return;
    
    if (!confirm(t("Êtes-vous sûr de vouloir supprimer cette voiture ? Cette action est irréversible."))) {
      return;
    }

    setIsDeleting(true);
    setError('');

    try {
      const token = localStorage.getItem('token');
      if (!token) {
        setError(t("Vous devez être connecté pour supprimer cette voiture"));
        setIsDeleting(false);
        return;
      }

      const res = await fetch(getApiUrl(`/api/car/delete/${car._id}`), {
        method: "DELETE",
        headers: {
          "Authorization": `Bearer ${token}`,
        },
      });

      // Check if response is JSON
      const contentType = res.headers.get("content-type");
      if (!contentType || !contentType.includes("application/json")) {
        const text = await res.text();
        console.error("Non-JSON response:", text.substring(0, 200));
        setError(t("Erreur serveur: réponse invalide"));
        setIsDeleting(false);
        return;
      }

      const data = await safeJsonResponse(res);
      if (!res.ok) {
        setError(data?.message || t("Erreur lors de la suppression"));
        setIsDeleting(false);
        return;
      }

      // Redirect to my-cars page
      router.push('/dashboard-seller/my-cars');
    } catch (error) {
      console.error('Error deleting car:', error);
      setError(t("Erreur de connexion. Veuillez réessayer."));
      setIsDeleting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center">
        <div className="text-center">
          <svg className="animate-spin h-12 w-12 text-teal-500 mx-auto" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
          </svg>
          <p className="mt-4 text-gray-600">{t('Chargement...')}</p>
        </div>
      </div>
    );
  }

  if (error || !car) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center">
        <div className="text-center">
          <h1 className="text-2xl font-bold text-gray-900 mb-4">
            {error || t("Véhicule non trouvé")}
          </h1>
          <Link href="/" className="text-teal-600 hover:text-teal-700">
            {t("Retour à l'accueil")}
          </Link>
        </div>
      </div>
    );
  }

  const owner = typeof car.owner === 'object' ? car.owner : null;
  const carName = `${car.brand} ${car.model} ${car.year}`;
  const carImageUrls =
    car.images?.map((img) => getImageUrl(img) || '/images/car1.png') ?? [];

  const openLightbox = (images: string[], index: number) => {
    if (images.length === 0) return;
    setLightbox({ open: true, images, index });
  };

  const openCarLightbox = (index: number) => {
    openLightbox(carImageUrls, index);
  };

  return (
    <div className="min-h-screen bg-white">
      <div className="container mx-auto px-4 lg:px-8 py-8">
        <div className="mb-6">
          <button
            type="button"
            onClick={() => router.back()}
            className="inline-flex items-center gap-2 text-gray-700 hover:text-teal-600 font-semibold transition-colors"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
            </svg>
            {t('Retour')}
          </button>
        </div>
        <div className="grid lg:grid-cols-3 gap-8">
          {/* Left Column - Images and Details */}
          <div className="lg:col-span-2 space-y-6">
            {/* Error Message */}
            {error && (
              <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded-lg mb-4">
                {error}
              </div>
            )}

            {/* Owner Actions */}
            {isOwner && !editing && (
              <div className="bg-teal-50 border border-teal-200 rounded-lg p-4 mb-6">
                <div className="flex items-center justify-between">
                  <p className="text-teal-800 font-semibold">{t("Vous êtes le propriétaire de cette voiture")}</p>
                  <div className="flex gap-2">
                    <button
                      onClick={() => setEditing(true)}
                      className="px-4 py-2 bg-teal-500 hover:bg-teal-600 text-white rounded-lg font-semibold transition-colors text-sm"
                    >
                      {t("Modifier")}
                    </button>
                    <button
                      onClick={handleDelete}
                      disabled={isDeleting}
                      className="px-4 py-2 bg-red-500 hover:bg-red-600 text-white rounded-lg font-semibold transition-colors text-sm disabled:opacity-50"
                    >
                      {isDeleting ? t('Suppression...') : t('Supprimer')}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Edit Form */}
            {isOwner && editing && (
              <div className="bg-white rounded-2xl shadow-md p-6 border border-gray-200 mb-6">
                <h2 className="text-2xl font-bold text-gray-900 mb-4">{t("Modifier la voiture")}</h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">{t('Marque')} *</label>
                    <input
                      type="text"
                      name="brand"
                      required
                      value={editFormData.brand}
                      onChange={handleEditChange}
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-teal-500 focus:border-teal-500"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">{t('Modèle')} *</label>
                    <input
                      type="text"
                      name="model"
                      required
                      value={editFormData.model}
                      onChange={handleEditChange}
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-teal-500 focus:border-teal-500"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">{t('Année')} *</label>
                    <input
                      type="number"
                      name="year"
                      required
                      min="1990"
                      max={new Date().getFullYear() + 1}
                      value={editFormData.year}
                      onChange={handleEditChange}
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-teal-500 focus:border-teal-500"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">{t('Kilométrage (km)')} *</label>
                    <input
                      type="number"
                      name="km"
                      required
                      min="0"
                      value={editFormData.km}
                      onChange={handleEditChange}
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-teal-500 focus:border-teal-500"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-sm font-medium text-gray-700 mb-2">{t('Prix (DA) *')}</label>
                    <input
                      type="number"
                      name="price"
                      required
                      min="0"
                      value={editFormData.price}
                      onChange={handleEditChange}
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-teal-500 focus:border-teal-500"
                    />
                  </div>
                </div>
                <div className="flex gap-4 mt-6">
                  <button
                    onClick={handleUpdate}
                    disabled={isUpdating}
                    className="flex-1 px-6 py-3 bg-teal-500 hover:bg-teal-600 text-white rounded-lg font-semibold transition-colors disabled:opacity-50"
                  >
                    {isUpdating ? t('Mise à jour...') : t('Enregistrer')}
                  </button>
                  <button
                    onClick={() => {
                      setEditing(false);
                      setError('');
                    }}
                    className="px-6 py-3 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg font-semibold transition-colors"
                  >
                    {t('Annuler')}
                  </button>
                </div>
              </div>
            )}

            {/* Main Image */}
            <button
              type="button"
              onClick={() => openCarLightbox(selectedImage)}
              disabled={!car.images || car.images.length === 0}
              className="group relative h-96 w-full overflow-hidden rounded-2xl border border-gray-200 text-left lg:h-[500px] disabled:cursor-default"
              aria-label={t('Cliquez pour agrandir')}
            >
              {car.images && car.images.length > 0 ? (
                <>
                  <CarGalleryImage
                    src={getImageUrl(car.images[selectedImage]) || '/images/car1.png'}
                    alt={carName}
                    className="absolute inset-0"
                    imageClassName="object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                    priority
                  />
                  <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/0 transition-colors group-hover:bg-black/10 pointer-events-none">
                    <span className="flex items-center gap-2 rounded-full bg-black/50 px-4 py-2 text-sm font-medium text-white opacity-0 transition-opacity group-hover:opacity-100">
                      <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0zM10 7v3m0 0v3m0-3h3m-3 0H7" />
                      </svg>
                      {t('Cliquez pour agrandir')}
                    </span>
                  </div>
                </>
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-gray-200">
                  <svg className="h-16 w-16 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                  </svg>
                </div>
              )}
            </button>

            {/* Thumbnail Images */}
            {car.images && car.images.length > 1 && (
            <div className="flex gap-3 overflow-x-auto pb-2">
              {car.images.map((img: string, index: number) => (
                <button
                  key={index}
                  onClick={() => {
                    setSelectedImage(index);
                    openCarLightbox(index);
                  }}
                  className={`relative h-24 w-24 flex-shrink-0 overflow-hidden rounded-lg border-2 transition-all ${
                    selectedImage === index
                      ? 'border-teal-500 scale-105'
                      : 'border-gray-200 hover:border-gray-300'
                  }`}
                >
                  <CarGalleryImage
                    src={getImageUrl(img) || '/images/car1.png'}
                    alt={`${carName} ${index + 1}`}
                    className="absolute inset-0"
                    priority={index === 0}
                    loading={index < 3 ? 'eager' : 'lazy'}
                  />
                </button>
              ))}
            </div>
            )}

            {/* Car Details */}
            <div className="bg-white/95 backdrop-blur-md rounded-3xl shadow-2xl p-8 border-2 border-gray-200/50">
              <h1 className="text-4xl font-bold bg-gradient-to-r from-blue-900 via-teal-700 to-cyan-600 bg-clip-text text-transparent mb-6 font-[var(--font-poppins)]">
                {carName}
              </h1>
              
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
                <div className="p-5 bg-gradient-to-br from-blue-50 to-cyan-50 rounded-2xl border-2 border-blue-200 hover:shadow-lg transition-all">
                  <p className="text-xs text-gray-600 mb-2 font-medium">{t('Année')}</p>
                  <p className="text-2xl font-bold bg-gradient-to-r from-blue-600 to-cyan-600 bg-clip-text text-transparent">{car.year}</p>
                </div>
                <div className="p-5 bg-gradient-to-br from-teal-50 to-cyan-50 rounded-2xl border-2 border-teal-200 hover:shadow-lg transition-all">
                  <p className="text-xs text-gray-600 mb-2 font-medium">{t('Kilométrage')}</p>
                  <p className="text-2xl font-bold bg-gradient-to-r from-teal-600 to-cyan-600 bg-clip-text text-transparent">{car.km.toLocaleString()} km</p>
                </div>
                <div className="p-5 bg-gradient-to-br from-green-50 to-emerald-50 rounded-2xl border-2 border-green-200 hover:shadow-lg transition-all">
                  <p className="text-xs text-gray-600 mb-2 font-medium">{t('Statut')}</p>
                  <p className="text-xl font-bold bg-gradient-to-r from-green-600 to-emerald-600 bg-clip-text text-transparent">
                    {car.status === 'no_proccess' ? t('Non traité') :
                     car.status === 'en_attente' ? t('En attente') :
                     car.status === 'actif' ? t('Actif') :
                     car.status === 'sold' ? t('Vendu') : car.status}
                  </p>
                </div>
                <div className="p-5 bg-gradient-to-br from-purple-50 to-pink-50 rounded-2xl border-2 border-purple-200 hover:shadow-lg transition-all">
                  <p className="text-xs text-gray-600 mb-2 font-medium">{t('Prix')}</p>
                  <p className="text-2xl font-bold bg-gradient-to-r from-purple-600 to-pink-600 bg-clip-text text-transparent">{car.price.toLocaleString()} {t('DA')}</p>
                </div>
              </div>

              {/* VIN Information - On separate line */}
              {car.vin && (
                <div className="mt-4 w-full">
                  <p className="text-sm font-semibold text-teal-800 mb-2">{t('Numéro VIN')}</p>
                  <div className="p-3 bg-teal-50 rounded-lg border border-teal-200">
                    <p className="text-base font-mono text-teal-900">{car.vin}</p>
                    {car.vinRemark && (
                      <p className="text-sm text-teal-700 italic mt-1">{car.vinRemark}</p>
                    )}
                  </div>
                </div>
              )}

              {/* Vehicle location */}
              {(car.locationCommune ||
                car.locationWilaya ||
                car.locationDaira ||
                car.locationFormattedAddress ||
                (car.locationLat != null && car.locationLng != null)) && (
                <div className="mt-6 bg-gradient-to-br from-emerald-50 via-teal-50 to-cyan-50 rounded-3xl shadow-xl p-8 border-2 border-teal-200/60">
                  <h2 className="text-2xl font-bold text-gray-900 mb-6 font-[var(--font-poppins)] flex items-center gap-3">
                    <div className="w-10 h-10 bg-gradient-to-br from-teal-500 to-cyan-500 rounded-xl flex items-center justify-center shadow-md">
                      <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                      </svg>
                    </div>
                    {t('Localisation du véhicule')}
                  </h2>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {car.locationCommune && (
                      <div className="bg-white rounded-xl p-4 border border-teal-100 shadow-sm">
                        <p className="text-xs text-gray-500 mb-1 font-medium">{t('Commune')}</p>
                        <p className="text-base font-semibold text-gray-900">{car.locationCommune}</p>
                      </div>
                    )}
                    {car.locationWilaya && (
                      <div className="bg-white rounded-xl p-4 border border-teal-100 shadow-sm">
                        <p className="text-xs text-gray-500 mb-1 font-medium">{t('Wilaya')}</p>
                        <p className="text-base font-semibold text-gray-900">{car.locationWilaya}</p>
                      </div>
                    )}
                    {car.locationDaira && (
                      <div className="bg-white rounded-xl p-4 border border-teal-100 shadow-sm">
                        <p className="text-xs text-gray-500 mb-1 font-medium">{t('Daira')}</p>
                        <p className="text-base font-semibold text-gray-900">{car.locationDaira}</p>
                      </div>
                    )}
                  </div>

                  {car.locationFormattedAddress && (
                    <div className="mt-4 bg-white rounded-xl p-4 border border-teal-100 shadow-sm">
                      <p className="text-xs text-gray-500 mb-1 font-medium">{t('Adresse')}</p>
                      <p className="text-sm font-medium text-gray-900 leading-relaxed">{car.locationFormattedAddress}</p>
                    </div>
                  )}

                  {car.locationLat != null && car.locationLng != null && (
                    <div className="mt-4 flex flex-wrap items-center gap-3">
                      <a
                        href={`https://www.google.com/maps/dir/?api=1&destination=${car.locationLat},${car.locationLng}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-teal-500 to-cyan-500 px-4 py-2.5 text-sm font-semibold text-white shadow-md transition-all hover:from-teal-600 hover:to-cyan-600 hover:shadow-lg"
                        title={t('Itinéraire Google Maps')}
                      >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7" />
                        </svg>
                        {t('Itinéraire Google Maps')}
                      </a>
                      <p className="text-xs text-gray-600">
                        GPS : {car.locationLat.toFixed(5)}, {car.locationLng.toFixed(5)}
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* Additional Information */}
              {(car.color || car.ports || car.boite || car.type_gaz || car.type_enegine || car.description || car.accident !== undefined || car.usedby) && (
                <div className="mt-6 bg-gradient-to-br from-gray-50 to-gray-100 rounded-3xl shadow-xl p-8 border-2 border-gray-200">
                  <h2 className="text-2xl font-bold text-gray-900 mb-6 font-[var(--font-poppins)] flex items-center gap-3">
                    <svg className="w-6 h-6 text-teal-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                    {t('Informations supplémentaires')}
                  </h2>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {car.color && (
                      <div className="bg-white rounded-xl p-4 border border-gray-200 shadow-sm">
                    <p className="text-xs text-gray-500 mb-1 font-medium">{t('Couleur')}</p>
                        <p className="text-base font-semibold text-gray-900">{car.color}</p>
                      </div>
                    )}
                    {car.ports && (
                      <div className="bg-white rounded-xl p-4 border border-gray-200 shadow-sm">
                        <p className="text-xs text-gray-500 mb-1 font-medium">{t('Nombre de portes')}</p>
                        <p className="text-base font-semibold text-gray-900">{car.ports}</p>
                      </div>
                    )}
                    {car.boite && (
                      <div className="bg-white rounded-xl p-4 border border-gray-200 shadow-sm">
                        <p className="text-xs text-gray-500 mb-1 font-medium">{t('Boîte de vitesses')}</p>
                        <p className="text-base font-semibold text-gray-900">
                          {car.boite === 'manuelle' ? 'Manuelle' : car.boite === 'auto' ? 'Automatique' : 'Semi-automatique'}
                        </p>
                      </div>
                    )}
                    {car.type_gaz && (
                      <div className="bg-white rounded-xl p-4 border border-gray-200 shadow-sm">
                        <p className="text-xs text-gray-500 mb-1 font-medium">{t('Type de carburant')}</p>
                        <p className="text-base font-semibold text-gray-900">
                          {car.type_gaz === 'diesel' ? 'Diesel' : car.type_gaz === 'gaz' ? 'Gaz' : car.type_gaz === 'essence' ? 'Essence' : 'Électrique'}
                        </p>
                      </div>
                    )}
                    {car.type_enegine && (
                      <div className="bg-white rounded-xl p-4 border border-gray-200 shadow-sm">
                        <p className="text-xs text-gray-500 mb-1 font-medium">{t('Type de moteur')}</p>
                        <p className="text-base font-semibold text-gray-900">{car.type_enegine}</p>
                      </div>
                    )}
                    {car.usedby && (
                      <div className="bg-white rounded-xl p-4 border border-gray-200 shadow-sm">
                        <p className="text-xs text-gray-500 mb-1 font-medium">{t('Utilisé par')}</p>
                        <p className="text-base font-semibold text-gray-900">{car.usedby}</p>
                      </div>
                    )}
                    {car.accident !== undefined && (
                      <div className="bg-white rounded-xl p-4 border border-gray-200 shadow-sm">
                        <p className="text-xs text-gray-500 mb-1 font-medium">{t('Accident')}</p>
                        <p className="text-base font-semibold">
                          {car.accident ? (
                            <span className="text-red-600">{t('Oui')}</span>
                          ) : (
                            <span className="text-green-600">{t('Non')}</span>
                          )}
                        </p>
                      </div>
                    )}
                    {car.description && (
                      <div className="md:col-span-2 lg:col-span-3 bg-white rounded-xl p-4 border border-gray-200 shadow-sm">
                        <p className="text-xs text-gray-500 mb-2 font-medium">{t('Description')}</p>
                        <p className="text-sm text-gray-900 whitespace-pre-wrap leading-relaxed">{car.description}</p>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* QR Code Section */}
              {car.qr && (
                <div className="bg-gradient-to-br from-teal-50 via-cyan-50 to-blue-50 rounded-3xl shadow-2xl p-8 border-2 border-teal-200/50 mt-6">
                  <h2 className="text-3xl font-bold bg-gradient-to-r from-teal-600 to-cyan-600 bg-clip-text text-transparent mb-6 font-[var(--font-poppins)] flex items-center gap-3">
                    <div className="w-12 h-12 bg-gradient-to-br from-teal-500 to-cyan-500 rounded-2xl flex items-center justify-center shadow-lg">
                      <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v1m6 11h2m-6 0h-2v4m0-11v3m0 0h.01M12 12h4.01M16 20h4M4 12h4m12 0h.01M5 8h2a1 1 0 001-1V5a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1zm12 0h2a1 1 0 001-1V5a1 1 0 00-1-1h-2a1 1 0 00-1 1v2a1 1 0 001 1zM5 20h2a1 1 0 001-1v-2a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1z" />
                      </svg>
                    </div>
                    {t('Code QR de vérification')}
                  </h2>
                  <div className="flex flex-col items-center gap-4">
                    <div className="bg-white p-4 rounded-2xl border-2 border-teal-300 shadow-lg">
                      <img 
                        src={car.qr} 
                        alt="QR Code de vérification" 
                        className="w-48 h-48"
                      />
                    </div>
                    <p className="text-sm text-gray-600 text-center max-w-md">
                      {t('Scannez ce code QR pour vérifier le statut de vérification de ce véhicule')}
                    </p>
                  </div>
                </div>
              )}

              {/* Show finished appointments with images and PDF */}
              {carAppointments.length > 0 && (
                <div className="bg-gradient-to-br from-purple-50 via-indigo-50 to-pink-50 rounded-3xl shadow-2xl p-8 border-2 border-purple-200/50 mt-6">
                  <h2 className="text-3xl font-bold bg-gradient-to-r from-purple-600 to-indigo-600 bg-clip-text text-transparent mb-6 font-[var(--font-poppins)] flex items-center gap-3">
                    <div className="w-12 h-12 bg-gradient-to-br from-purple-500 to-indigo-500 rounded-2xl flex items-center justify-center shadow-lg">
                      <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                      </svg>
                    </div>
                    {t('Rapport de vérification')}
                </h2>
                  
                  {carAppointments.map((appointment: any, idx: number) => (
                    <div key={idx} className="mb-8 last:mb-0 p-6 bg-white/80 backdrop-blur-sm rounded-2xl border-2 border-purple-200/50">
                      {appointment.id_workshop && (
                        <div className="mb-4 p-4 bg-gradient-to-r from-purple-100 to-indigo-100 rounded-xl border border-purple-200">
                          <p className="text-xs text-gray-600 mb-1 font-medium">{t('Atelier de vérification')}</p>
                          <div className="flex items-center gap-3">
                            {workshopImages[appointment.id_workshop._id || appointment.id_workshop.id] ? (
                              <div className="relative w-10 h-10 rounded-xl overflow-hidden border-2 border-purple-400">
                                <Image
                                  src={getImageUrl(workshopImages[appointment.id_workshop._id || appointment.id_workshop.id]) || '/images/default-avatar.png'}
                                  alt={appointment.id_workshop.name || 'Atelier'}
                                  fill
                                  className="object-cover"
                                  unoptimized
                                />
                              </div>
                            ) : (
                              <div className="w-10 h-10 bg-gradient-to-br from-purple-500 to-indigo-500 rounded-xl flex items-center justify-center text-white font-bold text-sm">
                                {(appointment.id_workshop.name || 'A')[0]}
                              </div>
                            )}
                            <Link 
                              href={`/workshops/${appointment.id_workshop._id || appointment.id_workshop.id}`}
                              className="text-lg font-bold text-gray-900 hover:text-purple-600 transition-colors"
                            >
                              {appointment.id_workshop.name || 'Atelier'}
                            </Link>
                            {appointment.id_workshop.certifie && (
                              <span className="inline-flex items-center px-2 py-0.5 bg-gradient-to-r from-green-500 to-emerald-500 text-white rounded-md text-xs font-bold shadow-sm">
                                <svg className="w-3 h-3 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                                </svg>
                                {t('Certifié')}
                              </span>
                            )}
                          </div>
              </div>
                      )}
                      
                      {/* Images */}
                      {appointment.images && appointment.images.length > 0 && (
                        <div className="mb-6">
                          <p className="text-base font-bold text-gray-800 mb-4 flex items-center gap-2">
                            <svg className="w-5 h-5 text-purple-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                            </svg>
                            {t('Images de vérification')} ({appointment.images.length})
                          </p>
                          <div className="grid grid-cols-3 gap-4">
                            {appointment.images.map((image: string, imgIdx: number) => (
                              <button
                                key={imgIdx}
                                type="button"
                                onClick={() =>
                                  openLightbox(
                                    appointment.images.map(
                                      (img: string) => getImageUrl(img) || img,
                                    ),
                                    imgIdx,
                                  )
                                }
                                className="group relative h-40 cursor-pointer overflow-hidden rounded-2xl border-2 border-gray-200 shadow-lg transition-all hover:shadow-xl"
                              >
                                <CarGalleryImage
                                  src={getImageUrl(image) || image}
                                  alt={`${t('Images de vérification')} ${imgIdx + 1}`}
                                  className="absolute inset-0"
                                  imageClassName="object-cover group-hover:scale-110 transition-transform duration-300"
                                  loading="lazy"
                                />
                                <div className="absolute inset-0 z-20 bg-gradient-to-t from-black/30 opacity-0 transition-opacity group-hover:opacity-100 pointer-events-none" />
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* PDF Report */}
                      {appointment.rapport_pdf && (
              <div>
                          <p className="text-base font-bold text-gray-800 mb-4 flex items-center gap-2">
                            <svg className="w-5 h-5 text-purple-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
                            </svg>
                            {t('Rapport PDF')}
                          </p>
                          <a
                            href={getImageUrl(appointment.rapport_pdf) || appointment.rapport_pdf}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-3 px-8 py-4 bg-gradient-to-r from-purple-500 to-indigo-500 hover:from-purple-600 hover:to-indigo-600 text-white rounded-xl font-semibold transition-all duration-200 shadow-xl hover:shadow-2xl hover:scale-105"
                          >
                            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
                            </svg>
                            {t('Voir le rapport PDF')}
                            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                      </svg>
                          </a>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right Column - Price and Contact */}
          <div className="lg:col-span-1">
            <div className="bg-white/95 backdrop-blur-md rounded-3xl shadow-2xl p-6 border-2 border-gray-200/50 sticky top-24 space-y-6">
              <div className="p-6 bg-gradient-to-br from-teal-50 to-cyan-50 rounded-2xl border-2 border-teal-200">
                <p className="text-sm text-gray-600 mb-2 font-medium">{t('Prix')}</p>
                <p className="text-5xl font-bold bg-gradient-to-r from-teal-600 to-cyan-600 bg-clip-text text-transparent font-[var(--font-poppins)]">
                  {car.price.toLocaleString()} {t('DA')}
                </p>
              </div>

              {owner && (
              <div className="pt-6 border-t border-gray-200">
                  <h3 className="text-xl font-bold bg-gradient-to-r from-blue-900 to-teal-700 bg-clip-text text-transparent mb-4 font-[var(--font-poppins)]">
                  {t('Vendeur')}
                </h3>
                <div className="space-y-3">
                    <div className="flex items-center gap-4 p-4 bg-gradient-to-br from-gray-50 to-white rounded-2xl border-2 border-gray-200 hover:shadow-lg transition-all">
                      {ownerImage ? (
                        <div className="relative w-14 h-14 rounded-2xl overflow-hidden border-2 border-teal-500 shadow-lg">
                          <Image
                            src={getImageUrl(ownerImage) || '/images/default-avatar.png'}
                            alt={`${owner.firstName} ${owner.lastName}`}
                            fill
                            className="object-cover"
                            unoptimized
                          />
                        </div>
                      ) : (
                        <div className="w-14 h-14 bg-gradient-to-br from-teal-500 to-cyan-500 rounded-2xl flex items-center justify-center text-white font-bold text-lg shadow-lg">
                          {owner.firstName[0]}{owner.lastName[0]}
                        </div>
                      )}
                    <div className="flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <Link 
                            href={`/users/${owner._id}`}
                            className="font-bold text-gray-900 text-lg hover:text-teal-600 transition-colors"
                          >
                            {owner.firstName} {owner.lastName}
                          </Link>
                          {owner.certifie && (
                            <span className="inline-flex items-center px-2 py-0.5 bg-gradient-to-r from-green-500 to-emerald-500 text-white rounded-md text-xs font-bold shadow-sm">
                              <svg className="w-3 h-3 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                              </svg>
                              Certifié
                            </span>
                          )}
                        </div>
                        <p className="text-sm text-gray-600">{t('Vendeur vérifié')}</p>
                        </div>
                    </div>
                  </div>
                </div>
              )}

              {isOwner && car.status === 'actif' && (
                <Suspense fallback={<div className="h-24 animate-pulse bg-purple-50 rounded-2xl" />}>
                  <CarSponsorPanel carId={car._id} carLabel={carName} />
                </Suspense>
              )}

              {owner && !isOwner && (
                <>
              {!showContact ? (
                <button
                  onClick={() => setShowContact(true)}
                      className="w-full py-4 bg-gradient-to-r from-teal-500 to-cyan-500 hover:from-teal-600 hover:to-cyan-600 text-white rounded-xl font-semibold transition-all duration-200 shadow-xl hover:shadow-2xl hover:scale-105 mt-6 flex items-center justify-center gap-2"
                >
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
                      </svg>
                      {t('Contacter le vendeur')}
                </button>
              ) : (
                    <div className="space-y-3 pt-4 border-t border-gray-200 mt-6">
                  <a
                        href={`tel:${owner.phone}`}
                        className="block w-full py-4 bg-gradient-to-r from-teal-500 to-cyan-500 hover:from-teal-600 hover:to-cyan-600 text-white rounded-xl font-semibold transition-all duration-200 shadow-xl hover:shadow-2xl text-center flex items-center justify-center gap-2"
                  >
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
                        </svg>
                        {owner.phone}
                  </a>
                  <a
                        href={`mailto:${owner.email}`}
                        className="block w-full py-4 bg-white hover:bg-gray-50 text-gray-700 rounded-xl font-semibold transition-all duration-200 text-center border-2 border-gray-200 hover:border-teal-300 shadow-md hover:shadow-lg flex items-center justify-center gap-2"
                      >
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                        </svg>
                        {t('Envoyer un email')}
                      </a>
                      
                      {/* Chat Button */}
                      {isAuthenticated && user && owner && typeof owner === 'object' && user._id !== owner._id && (
                        <button
                          onClick={() => setShowChatModal(true)}
                          className="w-full py-4 bg-gradient-to-r from-blue-500 to-indigo-500 hover:from-blue-600 hover:to-indigo-600 text-white rounded-xl font-semibold transition-all duration-200 shadow-xl hover:shadow-2xl text-center flex items-center justify-center gap-2"
                        >
                          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
                          </svg>
                          {t('Chat with him')}
                        </button>
                      )}
                </div>
                  )}
                </>
              )}

              <div className="pt-4 border-t border-gray-200">
                <p className="text-xs text-gray-500 text-center">
                  ⚠️ Ne partagez jamais vos informations personnelles avant de voir le véhicule
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Chat Modal - Rendered outside the grid structure */}
      {owner && showChatModal && typeof owner === 'object' && user && user._id !== owner._id && (
        <ChatModal
          isOpen={showChatModal}
          onClose={() => setShowChatModal(false)}
          otherUserId={owner._id}
          otherUserName={`${owner.firstName} ${owner.lastName}`}
          otherUserEmail={owner.email}
        />
      )}

      <ImageLightbox
        images={lightbox.images}
        initialIndex={lightbox.index}
        isOpen={lightbox.open}
        onClose={() => setLightbox((prev) => ({ ...prev, open: false }))}
        altPrefix={carName}
      />
    </div>
  );
}
