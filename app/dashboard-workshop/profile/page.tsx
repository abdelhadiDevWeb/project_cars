'use client';

import { getApiUrl, safeJsonResponse } from "../../../utils/api";
import Image from "next/image";
import { useState, useEffect, useRef } from "react";
import { useUser } from "../../../contexts/UserContext";
import { useRouter } from "next/navigation";
import { getImageUrl } from "../../../utils/backend";
import { useT } from "../../../utils/i18n";
import {
  dashboardPageClassWorkshop,
  dashboardTitleClass,
  dashboardSubtitleClass,
  dashboardCardClass,
} from "../../../hooks/useDashboardSidebar";
import WorkshopLocationPicker, {
  type WorkshopLocationValue,
} from "../../../components/WorkshopLocationPicker";

const mapsApiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;

export default function WorkshopProfilePage() {
  const router = useRouter();
  const { user, isLoading, updateUser, refreshUser, updateToken } = useUser();
  const t = useT();
  const [activeTab, setActiveTab] = useState('profile');
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    adr: '',
    price_visite: '',
    price_visit_mec: '',
    price_visit_paint: '',
  });

  const [workshopLocation, setWorkshopLocation] = useState<WorkshopLocationValue>({
    lat: null,
    lng: null,
    formattedAddress: '',
    googlePlaceId: null,
    locationCity: null,
    locationRegion: null,
    locationPostalCode: null,
    locationCountry: null,
    locationNeighborhood: null,
    locationStreetLine: null,
  });

  /** First paint may run before `useEffect` copies `user` into state — merge so the map never auto-locates over saved coords. */
  const effectiveWorkshopLocation: WorkshopLocationValue = {
    lat: workshopLocation.lat ?? user?.locationLat ?? null,
    lng: workshopLocation.lng ?? user?.locationLng ?? null,
    formattedAddress:
      workshopLocation.formattedAddress || user?.locationFormattedAddress || '',
    googlePlaceId: workshopLocation.googlePlaceId ?? user?.googlePlaceId ?? null,
    locationCity: workshopLocation.locationCity ?? user?.locationCity ?? null,
    locationRegion: workshopLocation.locationRegion ?? user?.locationRegion ?? null,
    locationPostalCode: workshopLocation.locationPostalCode ?? user?.locationPostalCode ?? null,
    locationCountry: workshopLocation.locationCountry ?? user?.locationCountry ?? null,
    locationNeighborhood: workshopLocation.locationNeighborhood ?? user?.locationNeighborhood ?? null,
    locationStreetLine: workshopLocation.locationStreetLine ?? user?.locationStreetLine ?? null,
  };

  const [passwordData, setPasswordData] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });

  const [isUpdating, setIsUpdating] = useState(false);
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [isDeletingImage, setIsDeletingImage] = useState(false);
  const [profileImage, setProfileImage] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [errors, setErrors] = useState<string[]>([]);
  const [success, setSuccess] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Load user data when component mounts or user changes
  useEffect(() => {
    if (user && !isLoading) {
      setFormData({
        name: user.name || '',
        email: user.email || '',
        phone: user.phone || '',
        adr: user.adr || '',
        price_visite: user.price_visite?.toString() || '',
        price_visit_mec: user.price_visit_mec?.toString() || '',
        price_visit_paint: user.price_visit_paint?.toString() || '',
      });
      setWorkshopLocation({
        lat: user.locationLat ?? null,
        lng: user.locationLng ?? null,
        formattedAddress: user.locationFormattedAddress || '',
        googlePlaceId: user.googlePlaceId ?? null,
        locationCity: user.locationCity ?? null,
        locationRegion: user.locationRegion ?? null,
        locationPostalCode: user.locationPostalCode ?? null,
        locationCountry: user.locationCountry ?? null,
        locationNeighborhood: user.locationNeighborhood ?? null,
        locationStreetLine: user.locationStreetLine ?? null,
      });
      // Fetch profile image
      fetchProfileImage();
    }
  }, [user, isLoading]);

  // Fetch profile image
  const fetchProfileImage = async () => {
    if (!user?._id && !user?.id) return;

    try {
      const token = localStorage.getItem('token');
      if (!token) return;

      const userId = user._id || user.id;
      const res = await fetch(getApiUrl(`/api/user-image/${userId}`), {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      if (res.ok) {
        const data = await safeJsonResponse(res);
        if (data.ok && data.userImage) {
          setProfileImage(data.userImage.image);
        }
      }
    } catch (error) {
      console.error('Error fetching profile image:', error);
    }
  };

  // Redirect if not authenticated
  useEffect(() => {
    if (!isLoading && !user) {
      router.push('/login');
    }
  }, [isLoading, user, router]);

  // Handle profile image upload
  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate file type
    const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif'];
    if (!allowedTypes.includes(file.type)) {
      setError(t("Type de fichier non autorisé. Seules les images (JPEG, PNG, WEBP, GIF) sont acceptées."));
      return;
    }

    // Validate file size (5MB max)
    if (file.size > 5 * 1024 * 1024) {
      setError(t("L'image est trop grande. La taille maximale est de 5MB."));
      return;
    }

    setIsUploadingImage(true);
    setError('');
    setSuccess('');

    try {
      const token = localStorage.getItem('token');
      if (!token) {
        router.push('/login');
        return;
      }

      const formData = new FormData();
      formData.append('profileImage', file);

      const res = await fetch(getApiUrl('/api/user-image/upload'), {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
        },
        body: formData,
      });

      // Check if response is JSON
      const contentType = res.headers.get("content-type");
      if (!contentType || !contentType.includes("application/json")) {
        const text = await res.text();
        console.error("Non-JSON response:", text.substring(0, 200));
        setError(t("Erreur serveur: réponse invalide"));
        setIsUploadingImage(false);
        return;
      }

      const data = await safeJsonResponse(res);

      if (!res.ok) {
        setError(data?.message || t("Erreur lors de l'upload de l'image"));
        setIsUploadingImage(false);
        return;
      }

      // Update profile image state
      if (data.userImage) {
        setProfileImage(data.userImage.image);
        // Dispatch event to update header image
        window.dispatchEvent(new CustomEvent('profileImageUpdated', { 
          detail: { image: data.userImage.image } 
        }));
      }

      setSuccess(t("Image de profil mise à jour avec succès"));
      setIsUploadingImage(false);
      
      // Clear success message after 3 seconds
      setTimeout(() => setSuccess(''), 3000);
      
      // Reset file input
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    } catch (error) {
      console.error('Error uploading profile image:', error);
      setError(t("Erreur de connexion. Veuillez réessayer."));
      setIsUploadingImage(false);
    }
  };

  // Handle profile image deletion
  const handleImageDelete = async () => {
    if (!confirm(t("Êtes-vous sûr de vouloir supprimer votre image de profil ?"))) {
      return;
    }

    setIsDeletingImage(true);
    setError('');
    setSuccess('');

    try {
      const token = localStorage.getItem('token');
      if (!token) {
        router.push('/login');
        return;
      }

      const res = await fetch(getApiUrl('/api/user-image/delete'), {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      // Check if response is JSON
      const contentType = res.headers.get("content-type");
      if (!contentType || !contentType.includes("application/json")) {
        const text = await res.text();
        console.error("Non-JSON response:", text.substring(0, 200));
        setError(t("Erreur serveur: réponse invalide"));
        setIsDeletingImage(false);
        return;
      }

      const data = await safeJsonResponse(res);

      if (!res.ok) {
        setError(data?.message || t("Erreur lors de la suppression de l'image"));
        setIsDeletingImage(false);
        return;
      }

      // Clear profile image
      setProfileImage(null);
      // Dispatch event to update header image
      window.dispatchEvent(new CustomEvent('profileImageUpdated', { 
        detail: { image: null } 
      }));
      setSuccess(t("Image de profil supprimée avec succès"));
      setIsDeletingImage(false);
      
      // Clear success message after 3 seconds
      setTimeout(() => setSuccess(''), 3000);
    } catch (error) {
      console.error('Error deleting profile image:', error);
      setError(t("Erreur de connexion. Veuillez réessayer."));
      setIsDeletingImage(false);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    // Clear errors when user starts typing
    if (error) setError('');
    if (errors.length > 0) setErrors([]);
    
    setFormData({
      ...formData,
      [e.target.name]: e.target.value,
    });
  };

  const handlePasswordChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    // Clear errors when user starts typing
    if (error) setError('');
    if (errors.length > 0) setErrors([]);
    
    setPasswordData({
      ...passwordData,
      [e.target.name]: e.target.value,
    });
  };

  const handleProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsUpdating(true);
    setError('');
    setSuccess('');

    try {
      const token = localStorage.getItem('token');
      if (!token) {
        router.push('/login');
        return;
      }

      const res = await fetch(getApiUrl('/api/auth/profile'), {
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name: formData.name,
          phone: formData.phone,
          adr: formData.adr,
          price_visite: formData.price_visite ? Number(formData.price_visite) : null,
          price_visit_mec: formData.price_visit_mec ? Number(formData.price_visit_mec) : null,
          price_visit_paint: formData.price_visit_paint ? Number(formData.price_visit_paint) : null,
          ...(effectiveWorkshopLocation.lat != null &&
          effectiveWorkshopLocation.lng != null &&
          !Number.isNaN(effectiveWorkshopLocation.lat) &&
          !Number.isNaN(effectiveWorkshopLocation.lng)
            ? {
                locationLat: effectiveWorkshopLocation.lat,
                locationLng: effectiveWorkshopLocation.lng,
                locationFormattedAddress: effectiveWorkshopLocation.formattedAddress || null,
                googlePlaceId: effectiveWorkshopLocation.googlePlaceId,
                locationCity: effectiveWorkshopLocation.locationCity || null,
                locationRegion: effectiveWorkshopLocation.locationRegion || null,
                locationPostalCode: effectiveWorkshopLocation.locationPostalCode || null,
                locationCountry: effectiveWorkshopLocation.locationCountry || null,
                locationNeighborhood: effectiveWorkshopLocation.locationNeighborhood || null,
                locationStreetLine: effectiveWorkshopLocation.locationStreetLine || null,
              }
            : {}),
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
        setError(data?.message || t("Erreur lors de la mise à jour du profil"));
        setIsUpdating(false);
        return;
      }

      // Update user context
      if (data.user) {
        updateUser(data.user);
        await refreshUser();
      }

      setSuccess(t("Profil mis à jour avec succès"));
      setIsUpdating(false);
      
      // Clear success message after 3 seconds
      setTimeout(() => setSuccess(''), 3000);
    } catch (error) {
      console.error('Error updating profile:', error);
      setError(t("Erreur de connexion. Veuillez réessayer."));
      setIsUpdating(false);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setErrors([]);
    setSuccess('');

    // Client-side validation
    if (passwordData.newPassword !== passwordData.confirmPassword) {
      setError(t('Les mots de passe ne correspondent pas'));
      return;
    }

    setIsChangingPassword(true);

    try {
      const token = localStorage.getItem('token');
      if (!token) {
        router.push('/login');
        return;
      }

      const res = await fetch(getApiUrl('/api/auth/password'), {
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          currentPassword: passwordData.currentPassword,
          newPassword: passwordData.newPassword,
        }),
      });

      // Check if response is JSON
      const contentType = res.headers.get("content-type");
      if (!contentType || !contentType.includes("application/json")) {
        const text = await res.text();
        console.error("Non-JSON response:", text.substring(0, 200));
        setError(t("Erreur serveur: réponse invalide"));
        setIsChangingPassword(false);
        return;
      }

      const data = await safeJsonResponse(res);

      if (!res.ok) {
        // Check for detailed validation errors
        if (data?.errors && Array.isArray(data.errors) && data.errors.length > 0) {
          setErrors(data.errors);
          setError(data?.message || t("Erreur de validation"));
        } else {
          setError(data?.message || t("Erreur lors du changement de mot de passe"));
          setErrors([]);
        }
        setIsChangingPassword(false);
        return;
      }

      // The server revokes every session on password change and returns a fresh token.
      if (typeof data?.token === "string") updateToken(data.token);
      setSuccess(t("Mot de passe modifié avec succès"));
      setPasswordData({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setErrors([]);
      setIsChangingPassword(false);
      
      // Clear success message after 3 seconds
      setTimeout(() => setSuccess(''), 3000);
    } catch (error) {
      console.error('Error changing password:', error);
      setError(t("Erreur de connexion. Veuillez réessayer."));
      setErrors([]);
      setIsChangingPassword(false);
    }
  };

  if (isLoading) {
    return (
      <div className={`${dashboardPageClassWorkshop} flex items-center justify-center min-h-[50vh]`}>
        <div className="text-center">
          <svg className="animate-spin h-12 w-12 text-blue-500 mx-auto" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
          </svg>
          <p className="mt-4 text-gray-600">{t('Chargement...')}</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return null;
  }

  return (
    <div className={dashboardPageClassWorkshop}>
      <div className="mb-4 sm:mb-6">
        <h1 className={dashboardTitleClass}>{t('Profil')}</h1>
        <p className={dashboardSubtitleClass}>{t('Gérez vos informations personnelles et paramètres')}</p>
      </div>

      {/* Warning messages based on workshop type */}
      {user.workshopType === 'mechanic' && (!user.price_visit_mec || user.price_visit_mec === 0) && (
        <div className="mb-6 bg-red-50 border-2 border-red-400 rounded-xl p-6 shadow-lg">
          <div className="flex items-start gap-4">
            <div className="flex-shrink-0">
              <svg className="w-8 h-8 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
            </div>
            <div className="flex-1">
              <h3 className="text-lg font-bold text-red-900 mb-2">{t('Prix de visite mécanique requis')}</h3>
              <p className="text-red-800 mb-3">
                {t("En tant qu'atelier de mécanique, vous devez définir votre prix de visite mécanique pour accéder à votre dashboard. Ce prix sera visible par les clients lors de la réservation d'un rendez-vous.")}
              </p>
              <p className="text-sm text-red-700 font-medium">
                {t('Veuillez remplir le champ "Prix de visite mécanique (DA)" ci-dessous et enregistrer vos modifications.')}
              </p>
            </div>
          </div>
        </div>
      )}
      
      {user.workshopType === 'paint_vehicle' && (!user.price_visit_paint || user.price_visit_paint === 0) && (
        <div className="mb-6 bg-red-50 border-2 border-red-400 rounded-xl p-6 shadow-lg">
          <div className="flex items-start gap-4">
            <div className="flex-shrink-0">
              <svg className="w-8 h-8 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
            </div>
            <div className="flex-1">
              <h3 className="text-lg font-bold text-red-900 mb-2">{t('Prix de visite peinture requis')}</h3>
              <p className="text-red-800 mb-3">
                {t("En tant qu'atelier de peinture véhicule, vous devez définir votre prix de visite peinture pour accéder à votre dashboard. Ce prix sera visible par les clients lors de la réservation d'un rendez-vous.")}
              </p>
              <p className="text-sm text-red-700 font-medium">
                {t('Veuillez remplir le champ "Prix de visite peinture (DA)" ci-dessous et enregistrer vos modifications.')}
              </p>
            </div>
          </div>
        </div>
      )}
      
      {user.workshopType === 'mechanic_paint_inspector' && (
        ((!user.price_visit_mec || user.price_visit_mec === 0) || (!user.price_visit_paint || user.price_visit_paint === 0)) && (
          <div className="mb-6 bg-red-50 border-2 border-red-400 rounded-xl p-6 shadow-lg">
            <div className="flex items-start gap-4">
              <div className="flex-shrink-0">
                <svg className="w-8 h-8 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
              </div>
              <div className="flex-1">
                <h3 className="text-lg font-bold text-red-900 mb-2">{t('Prix de visite requis')}</h3>
                <p className="text-red-800 mb-3">
                  {t("En tant qu'atelier de mécanique et peinture inspecteur, vous devez définir les deux prix de visite (mécanique et peinture) pour accéder à votre dashboard. Ces prix seront visibles par les clients lors de la réservation d'un rendez-vous.")}
                </p>
                <ul className="text-sm text-red-700 font-medium list-disc list-inside space-y-1">
                  {(!user.price_visit_mec || user.price_visit_mec === 0) && (
                    <li>{t('Prix de visite mécanique (DA) - requis')}</li>
                  )}
                  {(!user.price_visit_paint || user.price_visit_paint === 0) && (
                    <li>{t('Prix de visite peinture (DA) - requis')}</li>
                  )}
                </ul>
                <p className="text-sm text-red-700 font-medium mt-3">
                  {t('Veuillez remplir les champs manquants ci-dessous et enregistrer vos modifications.')}
                </p>
              </div>
            </div>
          </div>
        )
      )}

      <div className="max-w-4xl mx-auto">
        {/* Error/Success Messages */}
        {error && (
          <div className="mb-6 bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded-lg" role="alert">
            <div className="flex items-center justify-between mb-2">
              <span className="font-semibold">{error}</span>
              <button onClick={() => { setError(''); setErrors([]); }} className="text-red-700 hover:text-red-900">
                <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
                </svg>
              </button>
            </div>
            {errors.length > 0 && (
              <ul className="list-disc list-inside text-sm mt-2 space-y-1">
                {errors.map((err, index) => (
                  <li key={index}>{err}</li>
                ))}
              </ul>
            )}
          </div>
        )}

        {success && (
          <div className="mb-6 bg-green-100 border border-green-400 text-green-700 px-4 py-3 rounded-lg flex items-center justify-between" role="alert">
            <span>{success}</span>
            <button onClick={() => setSuccess('')} className="text-green-700 hover:text-green-900">
              <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
              </svg>
            </button>
          </div>
        )}

        {/* Profile Header */}
        <div className={`${dashboardCardClass} mb-4 sm:mb-6`}>
          <div className="flex flex-col sm:flex-row items-center gap-4 sm:gap-6">
            <div className="relative">
              {profileImage ? (
                <div className="relative w-24 h-24 rounded-full overflow-hidden border-4 border-blue-500 shadow-lg">
                  <Image
                    src={getImageUrl(profileImage) || '/images/default-avatar.png'}
                    alt={user.name || 'Atelier'}
                    fill
                    className="object-cover"
                    unoptimized
                  />
                </div>
              ) : (
                <div className="w-24 h-24 bg-gradient-to-br from-blue-600 to-indigo-500 rounded-full flex items-center justify-center text-white font-bold text-3xl shadow-lg border-4 border-blue-500">
                  {user.name ? user.name.substring(0, 2).toUpperCase() : 'AT'}
                </div>
              )}
              <input
                type="file"
                ref={fileInputRef}
                accept="image/jpeg,image/jpg,image/png,image/webp,image/gif"
                onChange={handleImageUpload}
                className="hidden"
                id="profile-image-upload"
                disabled={isUploadingImage || isDeletingImage}
              />
              <label
                htmlFor="profile-image-upload"
                className={`absolute bottom-0 right-0 bg-blue-500 hover:bg-blue-600 text-white rounded-full p-2 cursor-pointer shadow-lg transition-colors ${isUploadingImage || isDeletingImage ? 'opacity-50 cursor-not-allowed' : ''}`}
                    title={t('Modifier la photo de profil')}
              >
                {isUploadingImage ? (
                  <svg className="w-4 h-4 animate-spin" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                ) : (
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" />
                  </svg>
                )}
              </label>
              {profileImage && (
                <button
                  onClick={handleImageDelete}
                  disabled={isDeletingImage || isUploadingImage}
                  className="absolute top-0 right-0 bg-red-500 hover:bg-red-600 text-white rounded-full p-1.5 cursor-pointer shadow-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  title={t('Supprimer la photo de profil')}
                >
                  {isDeletingImage ? (
                    <svg className="w-3 h-3 animate-spin" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                    </svg>
                  ) : (
                    <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  )}
                </button>
              )}
            </div>
            <div className="flex-1">
              <h2 className="text-2xl font-bold text-gray-900 font-[var(--font-poppins)]">
                {user.name || t("Nom de l'atelier")}
              </h2>
              <p className="text-gray-600">{user.email}</p>
              <p className="text-gray-600">{user.phone}</p>
              <div className="flex items-center gap-2 mt-2">
                {user.certifie && (
                  <span className="px-3 py-1 bg-green-100 text-green-700 rounded-full text-xs font-bold flex items-center gap-1">
                    <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                    </svg>
                    {t('Atelier certifié')}
                  </span>
                )}
                {user.status ? (
                  <span className="px-3 py-1 bg-blue-100 text-blue-700 rounded-full text-xs font-bold">
                    {t('Compte actif')}
                  </span>
                ) : (
                  <span className="px-3 py-1 bg-yellow-100 text-yellow-700 rounded-full text-xs font-bold">
                    {t('Compte en attente')}
                  </span>
                )}
                {user.workshopType && (
                  <span className="px-3 py-1 bg-purple-100 text-purple-700 rounded-full text-xs font-bold">
                    {user.workshopType === 'mechanic' ? t('Mécanique') : 
                     user.workshopType === 'paint_vehicle' ? t('Peinture véhicule') : 
                     user.workshopType === 'mechanic_paint_inspector' ? t('Mécanique & Peinture Inspecteur') : 
                     user.workshopType}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="bg-white rounded-2xl shadow-lg border border-gray-200 mb-6">
          <div className="flex flex-col sm:flex-row border-b border-gray-200 overflow-x-auto">
            <button
              onClick={() => setActiveTab('profile')}
              className={`flex-1 w-full sm:w-auto px-4 sm:px-6 py-4 font-semibold transition-colors ${
                activeTab === 'profile'
                  ? 'text-blue-600 border-b-2 border-blue-600'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              {t("Informations de l'atelier")}
            </button>
            <button
              onClick={() => setActiveTab('password')}
              className={`flex-1 w-full sm:w-auto px-4 sm:px-6 py-4 font-semibold transition-colors ${
                activeTab === 'password'
                  ? 'text-blue-600 border-b-2 border-blue-600'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              {t('Mot de passe')}
            </button>
            {/* Settings tab removed */}
          </div>

          {/* Tab Content */}
          <div className="p-6">
            {activeTab === 'profile' && (
              <form onSubmit={handleProfileSubmit} className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <label htmlFor="name" className="block text-sm font-medium text-gray-700 mb-2">
                      {t("Nom de l'atelier")} *
                    </label>
                    <input
                      type="text"
                      id="name"
                      name="name"
                      required
                      value={formData.name}
                      onChange={handleChange}
                      className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    />
                  </div>

                  <div>
                    <label htmlFor="email" className="block text-sm font-medium text-gray-700 mb-2">
                      {t('Email')}
                    </label>
                    <input
                      type="email"
                      id="email"
                      name="email"
                      disabled
                      value={formData.email}
                      className="w-full px-4 py-3 border border-gray-300 rounded-lg bg-gray-100 text-gray-600 cursor-not-allowed"
                    />
                    <p className="text-xs text-gray-500 mt-1">{t("L'email ne peut pas être modifié")}</p>
                  </div>

                  <div>
                    <label htmlFor="phone" className="block text-sm font-medium text-gray-700 mb-2">
                      {t('Téléphone')} *
                    </label>
                    <input
                      type="tel"
                      id="phone"
                      name="phone"
                      required
                      value={formData.phone}
                      onChange={handleChange}
                      className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    />
                  </div>

                  <div className="md:col-span-2">
                    <label htmlFor="adr" className="block text-sm font-medium text-gray-700 mb-2">
                      {t('Adresse')} *
                    </label>
                    <input
                      type="text"
                      id="adr"
                      name="adr"
                      required
                      value={formData.adr}
                      onChange={handleChange}
                      className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    />
                  </div>

                  <div className="md:col-span-2 rounded-xl border border-blue-100 bg-blue-50/50 p-4">
                    <p className="mb-3 text-sm font-semibold text-gray-800">
                      {t('Localisation sur la carte')}
                    </p>
                    <WorkshopLocationPicker
                      apiKey={mapsApiKey}
                      mapProvider="google"
                      value={effectiveWorkshopLocation}
                      autoLocateIfEmpty
                      onChange={(loc) => {
                        setWorkshopLocation(loc);
                        if (loc.formattedAddress) {
                          setFormData((fd) => ({ ...fd, adr: loc.formattedAddress }));
                        }
                        if (error) setError('');
                        if (errors.length > 0) setErrors([]);
                      }}
                    />
                  </div>

                  {/* Price fields based on workshop type */}
                  {user.workshopType === 'mechanic' && (
                    <div>
                      <label htmlFor="price_visit_mec" className="block text-sm font-medium text-gray-700 mb-2">
                        {t('Prix de visite mécanique (DA) *')}
                      </label>
                      <input
                        type="number"
                        id="price_visit_mec"
                        name="price_visit_mec"
                        required
                        min="0"
                        step="0.01"
                        value={formData.price_visit_mec}
                        onChange={handleChange}
                        placeholder={t('Ex: 5000')}
                        className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                      />
                      <p className="text-xs text-gray-500 mt-1">{t('Ce prix sera visible par les clients lors de la réservation')}</p>
                    </div>
                  )}
                  
                  {user.workshopType === 'paint_vehicle' && (
                    <div>
                      <label htmlFor="price_visit_paint" className="block text-sm font-medium text-gray-700 mb-2">
                        {t('Prix de visite peinture (DA) *')}
                      </label>
                      <input
                        type="number"
                        id="price_visit_paint"
                        name="price_visit_paint"
                        required
                        min="0"
                        step="0.01"
                        value={formData.price_visit_paint}
                        onChange={handleChange}
                        placeholder={t('Ex: 5000')}
                        className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                      />
                      <p className="text-xs text-gray-500 mt-1">{t('Ce prix sera visible par les clients lors de la réservation')}</p>
                    </div>
                  )}
                  
                  {user.workshopType === 'mechanic_paint_inspector' && (
                    <>
                      <div>
                        <label htmlFor="price_visit_mec" className="block text-sm font-medium text-gray-700 mb-2">
                          {t('Prix de visite mécanique (DA) *')}
                        </label>
                        <input
                          type="number"
                          id="price_visit_mec"
                          name="price_visit_mec"
                          required
                          min="0"
                          step="0.01"
                          value={formData.price_visit_mec}
                          onChange={handleChange}
                          placeholder={t('Ex: 5000')}
                          className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                        />
                        <p className="text-xs text-gray-500 mt-1">{t('Ce prix sera visible par les clients lors de la réservation')}</p>
                      </div>
                      <div>
                        <label htmlFor="price_visit_paint" className="block text-sm font-medium text-gray-700 mb-2">
                          {t('Prix de visite peinture (DA) *')}
                        </label>
                        <input
                          type="number"
                          id="price_visit_paint"
                          name="price_visit_paint"
                          required
                          min="0"
                          step="0.01"
                          value={formData.price_visit_paint}
                          onChange={handleChange}
                          placeholder={t('Ex: 5000')}
                          className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                        />
                        <p className="text-xs text-gray-500 mt-1">{t('Ce prix sera visible par les clients lors de la réservation')}</p>
                      </div>
                    </>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row gap-3 sm:gap-4">
                  <button
                    type="submit"
                    disabled={isUpdating}
                    className="w-full sm:w-auto px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {isUpdating ? t('Mise à jour...') : t('Enregistrer les modifications')}
                  </button>
                </div>
              </form>
            )}

            {activeTab === 'password' && (
              <form onSubmit={handlePasswordSubmit} className="space-y-6">
                <div>
                  <label htmlFor="currentPassword" className="block text-sm font-medium text-gray-700 mb-2">
                    {t('Mot de passe actuel')} *
                  </label>
                  <input
                    type="password"
                    id="currentPassword"
                    name="currentPassword"
                    required
                    value={passwordData.currentPassword}
                    onChange={handlePasswordChange}
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>

                <div>
                  <label htmlFor="newPassword" className="block text-sm font-medium text-gray-700 mb-2">
                    {t('Nouveau mot de passe')} *
                  </label>
                  <input
                    type="password"
                    id="newPassword"
                    name="newPassword"
                    required
                    value={passwordData.newPassword}
                    onChange={handlePasswordChange}
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>

                <div>
                  <label htmlFor="confirmPassword" className="block text-sm font-medium text-gray-700 mb-2">
                    {t('Confirmer le nouveau mot de passe')} *
                  </label>
                  <input
                    type="password"
                    id="confirmPassword"
                    name="confirmPassword"
                    required
                    value={passwordData.confirmPassword}
                    onChange={handlePasswordChange}
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>

                <div className="flex flex-col sm:flex-row gap-3 sm:gap-4">
                  <button
                    type="submit"
                    disabled={isChangingPassword}
                    className="w-full sm:w-auto px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {isChangingPassword ? t('Changement en cours...') : t('Changer le mot de passe')}
                  </button>
                </div>
              </form>
            )}

            {/* Settings content removed */}
          </div>
        </div>
      </div>
    </div>
  );
}
