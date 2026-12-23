'use client';

import { getApiUrl, safeJsonResponse } from "../../../utils/api";
import Image from "next/image";
import Link from "next/link";
import { useState, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { getImageUrl } from "../../../utils/backend";
import QRCode from "react-qr-code";
import { useT } from "../../../utils/i18n";
import SponsorSection from "./SponsorSection";

const MY_CARS_FILTERS = ['all', 'no_proccess', 'en_attente', 'actif', 'sponsor'] as const;
type MyCarsFilter = (typeof MY_CARS_FILTERS)[number];

function isMyCarsFilter(value: string | null): value is MyCarsFilter {
  return !!value && (MY_CARS_FILTERS as readonly string[]).includes(value);
}

interface Car {
  _id: string;
  id?: string; // For compatibility
  brand: string;
  model: string;
  year: number;
  km: number;
  price: number;
  status: 'no_proccess' | 'en_attente' | 'actif' | 'sold';
  images: string[];
  owner: string;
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
  createdAt?: string;
  updatedAt?: string;
}

export default function MyCarsPage() {
  const t = useT();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [filter, setFilter] = useState('all');
  const [myCars, setMyCars] = useState<Car[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editingCar, setEditingCar] = useState<Car | null>(null);
  const [editFormData, setEditFormData] = useState({
    brand: '',
    model: '',
    year: '',
    km: '',
    price: '',
    color: '',
    ports: '',
    boite: '',
    type_gaz: '',
    type_enegine: '',
    description: '',
    accident: false,
    usedby: '',
  });
  const [isUpdating, setIsUpdating] = useState(false);
  const [deletingCarId, setDeletingCarId] = useState<string | null>(null);
  const [carToDelete, setCarToDelete] = useState<Car | null>(null);
  const [viewingCar, setViewingCar] = useState<Car | null>(null);
  const [selectedImageIndex, setSelectedImageIndex] = useState(0);
  const [editImages, setEditImages] = useState<File[]>([]);
  const [editImagePreviews, setEditImagePreviews] = useState<string[]>([]);
  const [existingImages, setExistingImages] = useState<string[]>([]);
  const [imagesToDelete, setImagesToDelete] = useState<string[]>([]);
  const [carAppointments, setCarAppointments] = useState<Record<string, any[]>>({});

  const setFilterAndUrl = (value: MyCarsFilter) => {
    setFilter(value);
    const params = new URLSearchParams(searchParams.toString());
    if (value === 'all') {
      params.delete('filter');
    } else {
      params.set('filter', value);
    }
    const qs = params.toString();
    router.replace(qs ? `/dashboard-seller/my-cars?${qs}` : '/dashboard-seller/my-cars', {
      scroll: false,
    });
  };

  useEffect(() => {
    const urlFilter = searchParams.get('filter');
    if (isMyCarsFilter(urlFilter)) {
      setFilter(urlFilter);
    } else if (searchParams.get('sponsor_payment')) {
      setFilter('sponsor');
    }
  }, [searchParams]);

  // Fetch cars from API
  useEffect(() => {
    const fetchCars = async () => {
      try {
        const token = localStorage.getItem('token');
        if (!token) {
          router.push('/login');
          return;
        }

        const res = await fetch(getApiUrl("/api/car/my-cars"), {
          method: "GET",
          headers: {
            "Authorization": `Bearer ${token}`,
          },
        });

        // Check if response is JSON
        const contentType = res.headers.get("content-type");
        if (!contentType || !contentType.includes("application/json")) {
          const text = await res.text();
          console.error("Non-JSON response:", text.substring(0, 200));
          setError(t("Erreur serveur: réponse invalide. Vérifiez que le serveur backend est démarré."));
          setLoading(false);
          return;
        }

        const data = await safeJsonResponse(res);
        if (!res.ok) {
          setError(data?.message || t("Erreur lors du chargement des voitures"));
          setLoading(false);
          return;
        }

        // Map _id to id for compatibility
        const carsWithId = (data.cars || []).map((car: any) => ({
          ...car,
          id: car._id || car.id,
        }));
        setMyCars(carsWithId);
        setLoading(false);
      } catch (error) {
        console.error('Error fetching cars:', error);
        setError(t("Erreur de connexion. Veuillez réessayer."));
        setLoading(false);
      }
    };

    fetchCars();
  }, [router]);

  // Check if we need to open edit modal from URL parameter
  useEffect(() => {
    const editCarId = searchParams.get('editCar');
    if (editCarId && myCars.length > 0) {
      const carToEdit = myCars.find(car => (car._id || car.id) === editCarId);
      if (carToEdit) {
        setEditingCar(carToEdit);
        setEditFormData({
          brand: carToEdit.brand,
          model: carToEdit.model,
          year: carToEdit.year.toString(),
          km: carToEdit.km.toString(),
          price: carToEdit.price.toString(),
          color: carToEdit.color || '',
          ports: carToEdit.ports?.toString() || '',
          boite: carToEdit.boite || '',
          type_gaz: carToEdit.type_gaz || '',
          type_enegine: carToEdit.type_enegine || '',
          description: carToEdit.description || '',
          accident: carToEdit.accident || false,
          usedby: carToEdit.usedby || '',
        });
        setExistingImages(carToEdit.images || []);
        setEditImagePreviews(carToEdit.images?.map(img => getImageUrl(img) || '') || []);
        // Remove the query parameter from URL
        router.replace('/dashboard-seller/my-cars', { scroll: false });
      }
    }
  }, [searchParams, myCars, router]);

  // Fetch appointments for each car
  useEffect(() => {
    const fetchAppointments = async () => {
      if (myCars.length === 0) return;

      try {
        const token = localStorage.getItem('token');
        if (!token) return;

        const res = await fetch(getApiUrl('/api/rdv-workshop/my-appointments'), {
          headers: {
            'Authorization': `Bearer ${token}`,
          },
        });

        if (res.ok) {
          const data = await safeJsonResponse(res);
          if (data.ok && data.appointments) {
            // Group appointments by car ID
            const appointmentsByCar: Record<string, any[]> = {};
            data.appointments.forEach((apt: any) => {
              const carId = apt.id_car?._id || apt.id_car?.id;
              if (carId) {
                if (!appointmentsByCar[carId]) {
                  appointmentsByCar[carId] = [];
                }
                appointmentsByCar[carId].push(apt);
              }
            });
            setCarAppointments(appointmentsByCar);
          }
        }
      } catch (error) {
        console.error('Error fetching appointments:', error);
      }
    };

    if (myCars.length > 0) {
      fetchAppointments();
    }
  }, [myCars]);

  const filteredCars = filter === 'all' 
    ? myCars 
    : myCars.filter(car => car.status === filter);

  const handleEdit = (car: Car) => {
    setEditingCar(car);
    setEditFormData({
      brand: car.brand,
      model: car.model,
      year: car.year.toString(),
      km: car.km.toString(),
      price: car.price.toString(),
      color: car.color || '',
      ports: car.ports?.toString() || '',
      boite: car.boite || '',
      type_gaz: car.type_gaz || '',
      type_enegine: car.type_enegine || '',
      description: car.description || '',
      accident: car.accident || false,
      usedby: car.usedby || '',
    });
    setEditImages([]);
    setEditImagePreviews([]);
    setExistingImages(car.images || []);
    setImagesToDelete([]);
  };

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      const files = Array.from(e.target.files);
      setEditImages(files);
      
      // Create previews
      const previews = files.map(file => URL.createObjectURL(file));
      setEditImagePreviews(previews);
    }
  };

  const removeImagePreview = (index: number) => {
    setEditImages(editImages.filter((_, i) => i !== index));
    setEditImagePreviews(editImagePreviews.filter((_, i) => i !== index));
  };

  const removeExistingImage = (imagePath: string) => {
    setImagesToDelete([...imagesToDelete, imagePath]);
    setExistingImages(existingImages.filter(img => img !== imagePath));
  };

  const restoreExistingImage = (imagePath: string) => {
    setImagesToDelete(imagesToDelete.filter(img => img !== imagePath));
    setExistingImages([...existingImages, imagePath]);
  };

  const handleUpdate = async (carId: string) => {
    setIsUpdating(true);
    setError('');

    try {
      const token = localStorage.getItem('token');
      if (!token) {
        router.push('/login');
        return;
      }

      // If images are being updated or deleted, use FormData
      if (editImages.length > 0 || imagesToDelete.length > 0) {
        const formData = new FormData();
        formData.append('brand', editFormData.brand);
        formData.append('model', editFormData.model);
        formData.append('year', editFormData.year);
        formData.append('km', editFormData.km);
        formData.append('price', editFormData.price);
        if (editFormData.color) formData.append('color', editFormData.color);
        if (editFormData.ports) formData.append('ports', editFormData.ports);
        if (editFormData.boite) formData.append('boite', editFormData.boite);
        if (editFormData.type_gaz) formData.append('type_gaz', editFormData.type_gaz);
        if (editFormData.type_enegine) formData.append('type_enegine', editFormData.type_enegine);
        if (editFormData.description) formData.append('description', editFormData.description);
        formData.append('accident', editFormData.accident ? 'true' : 'false');
        if (editFormData.usedby) formData.append('usedby', editFormData.usedby);
        
        // Add new images
        editImages.forEach((image) => {
          formData.append('images', image);
        });

        // Add images to delete (always send, even if empty array)
        formData.append('imagesToDelete', JSON.stringify(imagesToDelete));

        // Add existing images to keep (always send, even if empty array)
        formData.append('existingImages', JSON.stringify(existingImages));

        const res = await fetch(getApiUrl(`/api/car/update/${carId}`), {
          method: "PUT",
          headers: {
            "Authorization": `Bearer ${token}`,
          },
          body: formData,
        });

        // Check if response is JSON
        const contentType = res.headers.get("content-type");
        if (!contentType || !contentType.includes("application/json")) {
          const text = await res.text();
          console.error("Non-JSON response:", text.substring(0, 200));
          setError(t("Erreur serveur: réponse invalide. Vérifiez que le serveur backend est démarré."));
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
        setMyCars(myCars.map(car => 
          (car._id || car.id) === carId ? { ...car, ...data.car, id: data.car._id || data.car.id, _id: data.car._id || car._id } : car
        ));
        setEditingCar(null);
        setEditImages([]);
        setEditImagePreviews([]);
        setExistingImages([]);
        setImagesToDelete([]);
        setIsUpdating(false);
        return;
      }

      // No images to update or delete, use JSON
      const res = await fetch(getApiUrl(`/api/car/update/${carId}`), {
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
          color: editFormData.color || null,
          ports: editFormData.ports ? parseInt(editFormData.ports) : null,
          boite: editFormData.boite || null,
          type_gaz: editFormData.type_gaz || null,
          type_enegine: editFormData.type_enegine || null,
          description: editFormData.description || null,
          accident: editFormData.accident,
          usedby: editFormData.usedby || null,
        }),
      });

      // Check if response is JSON
      const contentType = res.headers.get("content-type");
      if (!contentType || !contentType.includes("application/json")) {
        const text = await res.text();
        console.error("Non-JSON response:", text.substring(0, 200));
        setError(t("Erreur serveur: réponse invalide. Vérifiez que le serveur backend est démarré."));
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
      setMyCars(myCars.map(car => 
        (car._id || car.id) === carId ? { ...car, ...data.car, id: data.car._id || data.car.id, _id: data.car._id || car._id } : car
      ));
      setEditingCar(null);
      setEditImages([]);
      setEditImagePreviews([]);
      setExistingImages([]);
      setImagesToDelete([]);
      setIsUpdating(false);
    } catch (error) {
      console.error('Error updating car:', error);
      setError(t("Erreur de connexion. Veuillez réessayer."));
      setIsUpdating(false);
    }
  };

  const handleEditChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value, type } = e.target;
    setEditFormData({
      ...editFormData,
      [name]: type === 'checkbox' ? (e.target as HTMLInputElement).checked : value,
    });
  };

  const handleDelete = async (carId: string) => {
    setDeletingCarId(carId);
    setError('');

    try {
      const token = localStorage.getItem('token');
      if (!token) {
        router.push('/login');
        return;
      }

      const res = await fetch(getApiUrl(`/api/car/delete/${carId}`), {
        method: "DELETE",
        headers: {
          "Authorization": `Bearer ${token}`,
        },
      });

      const contentType = res.headers.get("content-type");
      if (!contentType || !contentType.includes("application/json")) {
        const text = await res.text();
        console.error("Non-JSON response:", text.substring(0, 200));
        setError(t("Erreur serveur: réponse invalide. Vérifiez que le serveur backend est démarré."));
        setDeletingCarId(null);
        return;
      }

      const data = await safeJsonResponse(res);
      if (!res.ok) {
        setError(data?.message || t("Erreur lors de la suppression"));
        setDeletingCarId(null);
        return;
      }

      setMyCars(myCars.filter(car => (car._id || car.id) !== carId));
      if (viewingCar && (viewingCar._id || viewingCar.id) === carId) {
        setViewingCar(null);
      }
      setCarToDelete(null);
      setDeletingCarId(null);
    } catch (error) {
      console.error('Error deleting car:', error);
      setError(t("Erreur de connexion. Veuillez réessayer."));
      setDeletingCarId(null);
    }
  };

  const getStatusLabel = (status: string) => {
    switch (status) {
      case 'no_proccess':
        return t('Non traité');
      case 'en_attente':
        return t('En attente');
      case 'actif':
        return t('Actif');
      case 'sold':
        return t('Vendu');
      default:
        return status;
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'no_proccess':
        return 'bg-gray-500 text-white';
      case 'en_attente':
        return 'bg-yellow-500 text-white';
      case 'actif':
        return 'bg-green-500 text-white';
      case 'sold':
        return 'bg-blue-500 text-white';
      default:
        return 'bg-gray-500 text-white';
    }
  };

  return (
    <>
    <div className="p-3 sm:p-4 md:p-6 max-w-full overflow-x-hidden bg-gradient-to-br from-gray-50 via-teal-50/30 to-gray-100">
      <div className="mb-6 flex flex-col sm:flex-row gap-3 sm:gap-4 items-start sm:items-center justify-between">
        <div>
          <h1 className="text-xl sm:text-2xl md:text-3xl font-bold text-gray-900 font-[var(--font-poppins)] mb-2">{t('Mes voitures')}</h1>
          <p className="text-gray-600">{t('Gérez toutes vos annonces de véhicules')}</p>
        </div>
        <Link
          href="/dashboard-seller/add-car"
          className="w-full sm:w-auto px-6 py-3 bg-teal-500 hover:bg-teal-600 text-white rounded-lg font-semibold transition-colors shadow-lg flex items-center justify-center gap-2"
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
          </svg>
          {t('Ajouter une voiture')}
        </Link>
      </div>
        {error && (
          <div className="mb-6 bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded-lg flex items-center justify-between" role="alert">
            <span>{error}</span>
            <button onClick={() => setError('')} className="text-red-700 hover:text-red-900">
              <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
              </svg>
            </button>
          </div>
        )}

        {/* Filters */}
        <div className="bg-white rounded-2xl shadow-lg p-4 sm:p-6 border border-gray-200 mb-6 overflow-x-auto">
          <div className="flex flex-wrap gap-3 min-w-0">
            {[
              { value: 'all', label: t('Toutes'), count: myCars.length },
              { value: 'no_proccess', label: t('Non traité'), count: myCars.filter(c => c.status === 'no_proccess').length },
              { value: 'en_attente', label: t('En attente'), count: myCars.filter(c => c.status === 'en_attente').length },
              { value: 'actif', label: t('Actives'), count: myCars.filter(c => c.status === 'actif').length },
              // { value: 'sold', label: t('Vendues'), count: myCars.filter(c => c.status === 'sold').length },
            ].map((filterOption) => (
              <button
                key={filterOption.value}
                onClick={() => setFilterAndUrl(filterOption.value as MyCarsFilter)}
                className={`px-6 py-2 rounded-lg font-semibold transition-colors ${
                  filter === filterOption.value
                    ? 'bg-teal-500 text-white'
                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
              >
                {filterOption.label} ({filterOption.count})
              </button>
            ))}
            <button
              onClick={() => setFilterAndUrl('sponsor')}
              className={`px-6 py-2 rounded-lg font-semibold transition-colors flex items-center gap-2 ${
                filter === 'sponsor'
                  ? 'bg-gradient-to-r from-purple-600 to-indigo-600 text-white shadow-md'
                  : 'bg-purple-50 text-purple-700 hover:bg-purple-100 border border-purple-200'
              }`}
            >
              <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
              </svg>
              {t('Sponsor')}
            </button>
          </div>
        </div>

        {filter === 'sponsor' ? (
          <SponsorSection />
        ) : loading ? (
          <div className="text-center py-12">
            <svg className="animate-spin h-12 w-12 text-teal-500 mx-auto" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
            </svg>
            <p className="mt-4 text-gray-600">{t('Chargement de vos voitures...')}</p>
          </div>
        ) : (
          <>
        {/* Cars Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredCars.map((car) => (
                <div key={car._id || car.id} className="bg-white rounded-2xl shadow-lg overflow-hidden border border-gray-200 hover:shadow-xl transition-all">
              <div className="relative h-48">
                    {car.images && car.images.length > 0 && getImageUrl(car.images[0]) ? (
                <Image
                        src={getImageUrl(car.images[0])!}
                        alt={`${car.brand} ${car.model}`}
                  fill
                  className="object-cover"
                        unoptimized
                />
                    ) : (
                      <div className="w-full h-full bg-gray-200 flex items-center justify-center">
                        <svg className="w-16 h-16 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                        </svg>
                        <span className="ml-2 text-gray-500 text-sm">{t('Aucune image')}</span>
                      </div>
                    )}
                <div className="absolute top-4 left-4">
                      <span className={`px-3 py-1.5 rounded-full text-xs font-bold ${getStatusColor(car.status)}`}>
                        {getStatusLabel(car.status)}
                  </span>
                </div>
              </div>
              
              <div className="p-5 space-y-3">
                    <h3 className="text-xl font-bold text-gray-900 font-[var(--font-poppins)]">
                      {car.brand} {car.model} {car.year}
                    </h3>
                
                <div className="flex items-center gap-4 text-gray-600 text-sm">
                  <span className="flex items-center gap-1">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                        {car.km.toLocaleString()} km
                  </span>
                  <span className="flex items-center gap-1">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                        {car.year}
                  </span>
                </div>
                
                {/* VIN on separate line */}
                {car.vin && (
                  <div className="flex items-center gap-2 text-teal-600 font-semibold text-sm mt-2">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                    </svg>
                    <span className="font-mono">VIN: {car.vin}</span>
                  </div>
                )}
                
                <div className="text-2xl font-bold text-teal-600 font-[var(--font-poppins)]">
                      {car.price.toLocaleString()} {t('DA')}
                </div>

                    {/* Show finished appointments with images and PDF */}
                    {carAppointments[car._id]?.some((apt: any) => apt.status === 'finish') && (
                      <div className="bg-purple-50 rounded-lg p-3 border border-purple-200">
                        <h4 className="text-xs font-semibold text-gray-700 mb-2 flex items-center gap-1">
                          <svg className="w-4 h-4 text-purple-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                          Rapport de vérification
                        </h4>
                        {carAppointments[car._id]
                          .filter((apt: any) => apt.status === 'finish')
                          .map((apt: any, idx: number) => (
                            <div key={idx} className="space-y-2">
                              {/* Images */}
                              {apt.images && apt.images.length > 0 && (
                                <div>
                                  <p className="text-xs text-gray-600 mb-1">Images ({apt.images.length})</p>
                                  <div className="grid grid-cols-3 gap-1">
                                    {apt.images.slice(0, 3).map((image: string, imgIdx: number) => (
                                      <div key={imgIdx} className="relative h-12 rounded overflow-hidden border border-gray-300">
                                        <Image
                                          src={getImageUrl(image) || image}
                                          alt={`Image ${imgIdx + 1}`}
                                          fill
                                          className="object-cover"
                                          unoptimized
                                        />
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              )}
                              {/* PDF */}
                              {apt.rapport_pdf && (
                                <a
                                  href={getImageUrl(apt.rapport_pdf) || apt.rapport_pdf}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 px-2 py-1 bg-purple-500 hover:bg-purple-600 text-white rounded text-xs font-medium transition-colors"
                                >
                                  <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
                    </svg>
                                  PDF
                                </a>
                              )}
                            </div>
                          ))}
                </div>
                    )}

                <div className="flex flex-col sm:flex-row gap-2 pt-2">
                      <button
                        onClick={() => {
                          setViewingCar(car);
                          setSelectedImageIndex(0);
                        }}
                    className="w-full sm:flex-1 px-4 py-2 bg-teal-500 hover:bg-teal-600 text-white rounded-lg font-semibold transition-colors text-center text-sm"
                  >
                    {t('Voir')}
                      </button>
                      <button 
                        onClick={() => handleEdit(car)}
                        className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg font-semibold transition-colors text-sm"
                      >
                    {t('Modifier')}
                  </button>
                      <button 
                        onClick={() => setCarToDelete(car)}
                        disabled={deletingCarId === (car._id || car.id)!}
                        className="px-4 py-2 bg-red-100 hover:bg-red-200 text-red-700 rounded-lg font-semibold transition-colors text-sm disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {deletingCarId === (car._id || car.id)! ? t('Suppression...') : t('Supprimer')}
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>

            {/* Edit Modal */}
            {editingCar && (
              <div className="fixed inset-0 bg-gray-500/60 backdrop-blur-sm flex items-center justify-center z-50 p-3 sm:p-4 animate-fadeIn">
                <div className="bg-white rounded-3xl shadow-2xl max-w-5xl w-full max-h-[90vh] overflow-y-auto mx-3 sm:mx-4 border border-gray-200 animate-slideUp">
                  {/* Header with Gradient */}
                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 sm:gap-4 p-4 sm:p-6 bg-gradient-to-r from-teal-500 via-teal-600 to-cyan-500 rounded-t-3xl">
                    <div className="flex items-center gap-4">
                      <div className="w-12 h-12 bg-white/20 backdrop-blur-sm rounded-xl flex items-center justify-center">
                        <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                        </svg>
                      </div>
                      <div>
                        <h2 className="text-2xl font-bold text-white font-[var(--font-poppins)]">
                          {t('Modifier la voiture')}
                        </h2>
                        <p className="text-sm text-teal-50 mt-1">
                          {editingCar.brand} {editingCar.model} {editingCar.year}
                        </p>
                      </div>
                    </div>
                    <button
                      onClick={() => setEditingCar(null)}
                      className="text-white/80 hover:text-white hover:bg-white/20 transition-all p-2 rounded-lg"
                    >
                      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                      </svg>
                    </button>
                  </div>

                  <div className="p-4 sm:p-6 space-y-6">
                    {/* Basic Information Card */}
                    <div className="bg-gradient-to-br from-gray-50 to-gray-100 rounded-2xl p-6 border border-gray-200 shadow-sm">
                      <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
                        <svg className="w-5 h-5 text-teal-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                        {t('Informations générales')}
                      </h3>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="bg-white rounded-xl p-4 border border-gray-200 shadow-sm">
                          <label className="block text-sm font-medium text-gray-700 mb-2 flex items-center gap-2">
                            <svg className="w-4 h-4 text-teal-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z" />
                            </svg>
                            {t('Marque')} *
                          </label>
                          <input
                            type="text"
                            name="brand"
                            required
                            value={editFormData.brand}
                            onChange={handleEditChange}
                            className="w-full px-4 py-3 border-2 border-gray-200 rounded-lg focus:ring-2 focus:ring-teal-500 focus:border-teal-500 transition-all bg-white"
                          />
                        </div>

                        <div className="bg-white rounded-xl p-4 border border-gray-200 shadow-sm">
                          <label className="block text-sm font-medium text-gray-700 mb-2 flex items-center gap-2">
                            <svg className="w-4 h-4 text-teal-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                            </svg>
                            {t('Modèle')} *
                          </label>
                          <input
                            type="text"
                            name="model"
                            required
                            value={editFormData.model}
                            onChange={handleEditChange}
                            className="w-full px-4 py-3 border-2 border-gray-200 rounded-lg focus:ring-2 focus:ring-teal-500 focus:border-teal-500 transition-all bg-white"
                          />
                        </div>

                        <div className="bg-white rounded-xl p-4 border border-gray-200 shadow-sm">
                          <label className="block text-sm font-medium text-gray-700 mb-2 flex items-center gap-2">
                            <svg className="w-4 h-4 text-teal-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                            </svg>
                            {t('Année')} *
                          </label>
                          <input
                            type="number"
                            name="year"
                            required
                            min="1990"
                            max={new Date().getFullYear() + 1}
                            value={editFormData.year}
                            onChange={handleEditChange}
                            className="w-full px-4 py-3 border-2 border-gray-200 rounded-lg focus:ring-2 focus:ring-teal-500 focus:border-teal-500 transition-all bg-white"
                          />
                        </div>

                        <div className="bg-white rounded-xl p-4 border border-gray-200 shadow-sm">
                          <label className="block text-sm font-medium text-gray-700 mb-2 flex items-center gap-2">
                            <svg className="w-4 h-4 text-teal-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                            </svg>
                            Kilométrage (km) *
                          </label>
                          <input
                            type="number"
                            name="km"
                            required
                            min="0"
                            value={editFormData.km}
                            onChange={handleEditChange}
                            className="w-full px-4 py-3 border-2 border-gray-200 rounded-lg focus:ring-2 focus:ring-teal-500 focus:border-teal-500 transition-all bg-white"
                          />
                        </div>

                        <div className="md:col-span-2 bg-white rounded-xl p-4 border border-gray-200 shadow-sm">
                          <label className="block text-sm font-medium text-gray-700 mb-2 flex items-center gap-2">
                            <svg className="w-4 h-4 text-teal-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                            </svg>
                            Prix (DA) *
                          </label>
                          <input
                            type="number"
                            name="price"
                            required
                            min="0"
                            value={editFormData.price}
                            onChange={handleEditChange}
                            className="w-full px-4 py-3 border-2 border-gray-200 rounded-lg focus:ring-2 focus:ring-teal-500 focus:border-teal-500 transition-all bg-white"
                          />
                        </div>
                      </div>

                      {/* Additional Information */}
                      <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="bg-white rounded-xl p-4 border border-gray-200 shadow-sm">
                          <label className="block text-sm font-medium text-gray-700 mb-2">
                            Couleur
                          </label>
                          <input
                            type="text"
                            name="color"
                            value={editFormData.color}
                            onChange={handleEditChange}
                            className="w-full px-4 py-3 border-2 border-gray-200 rounded-lg focus:ring-2 focus:ring-teal-500 focus:border-teal-500 transition-all bg-white"
                            placeholder="Ex: Noir, Blanc"
                          />
                        </div>

                        <div className="bg-white rounded-xl p-4 border border-gray-200 shadow-sm">
                          <label className="block text-sm font-medium text-gray-700 mb-2">
                            Nombre de portes
                          </label>
                          <input
                            type="number"
                            name="ports"
                            min="2"
                            max="6"
                            value={editFormData.ports}
                            onChange={handleEditChange}
                            className="w-full px-4 py-3 border-2 border-gray-200 rounded-lg focus:ring-2 focus:ring-teal-500 focus:border-teal-500 transition-all bg-white"
                            placeholder="Ex: 3, 4, 5"
                          />
                        </div>

                        <div className="bg-white rounded-xl p-4 border border-gray-200 shadow-sm">
                          <label className="block text-sm font-medium text-gray-700 mb-2">
                            Boîte de vitesses
                          </label>
                          <select
                            name="boite"
                            value={editFormData.boite}
                            onChange={handleEditChange}
                            className="w-full px-4 py-3 border-2 border-gray-200 rounded-lg focus:ring-2 focus:ring-teal-500 focus:border-teal-500 transition-all bg-white"
                          >
                            <option value="">Sélectionner</option>
                            <option value="manuelle">Manuelle</option>
                            <option value="auto">Automatique</option>
                            <option value="semi-auto">Semi-automatique</option>
                          </select>
                        </div>

                        <div className="bg-white rounded-xl p-4 border border-gray-200 shadow-sm">
                          <label className="block text-sm font-medium text-gray-700 mb-2">
                            Type de carburant
                          </label>
                          <select
                            name="type_gaz"
                            value={editFormData.type_gaz}
                            onChange={handleEditChange}
                            className="w-full px-4 py-3 border-2 border-gray-200 rounded-lg focus:ring-2 focus:ring-teal-500 focus:border-teal-500 transition-all bg-white"
                          >
                            <option value="">Sélectionner</option>
                            <option value="diesel">Diesel</option>
                            <option value="gaz">Gaz</option>
                            <option value="essence">Essence</option>
                            <option value="electrique">Électrique</option>
                          </select>
                        </div>

                        <div className="bg-white rounded-xl p-4 border border-gray-200 shadow-sm">
                          <label className="block text-sm font-medium text-gray-700 mb-2">
                            Type de moteur
                          </label>
                          <input
                            type="text"
                            name="type_enegine"
                            value={editFormData.type_enegine}
                            onChange={handleEditChange}
                            className="w-full px-4 py-3 border-2 border-gray-200 rounded-lg focus:ring-2 focus:ring-teal-500 focus:border-teal-500 transition-all bg-white"
                            placeholder="Ex: 1.6L, 2.0L Turbo"
                          />
                        </div>

                        <div className="bg-white rounded-xl p-4 border border-gray-200 shadow-sm">
                          <label className="block text-sm font-medium text-gray-700 mb-2">
                            Utilisé par
                          </label>
                          <input
                            type="text"
                            name="usedby"
                            value={editFormData.usedby}
                            onChange={handleEditChange}
                            className="w-full px-4 py-3 border-2 border-gray-200 rounded-lg focus:ring-2 focus:ring-teal-500 focus:border-teal-500 transition-all bg-white"
                            placeholder="Ex: Particulier, Professionnel"
                          />
                        </div>

                        <div className="md:col-span-2 bg-white rounded-xl p-4 border border-gray-200 shadow-sm">
                          <label className="flex items-center gap-3 cursor-pointer">
                            <input
                              type="checkbox"
                              name="accident"
                              checked={editFormData.accident}
                              onChange={handleEditChange}
                              className="w-5 h-5 text-teal-600 border-gray-300 rounded focus:ring-teal-500"
                            />
                            <span className="text-sm font-medium text-gray-700">
                              Le véhicule a été impliqué dans un accident
                            </span>
                          </label>
                        </div>

                        <div className="md:col-span-2 bg-white rounded-xl p-4 border border-gray-200 shadow-sm">
                          <label className="block text-sm font-medium text-gray-700 mb-2">
                            Description
                          </label>
                          <textarea
                            name="description"
                            value={editFormData.description}
                            onChange={handleEditChange}
                            rows={5}
                            maxLength={2000}
                            className="w-full px-4 py-3 border-2 border-gray-200 rounded-lg focus:ring-2 focus:ring-teal-500 focus:border-teal-500 transition-all bg-white resize-none"
                            placeholder="Décrivez votre véhicule (état, équipements, historique, etc.)"
                          />
                          <p className="mt-1 text-xs text-gray-500">
                            {(editFormData.description || '').length}/2000 caractères
                          </p>
                        </div>
                      </div>

                      {/* VIN Display (Read-only) */}
                      {editingCar.vin && (
                        <div className="mt-4 bg-teal-50 rounded-xl p-4 border-2 border-teal-200">
                          <label className="block text-sm font-medium text-teal-800 mb-2 flex items-center gap-2">
                            <svg className="w-4 h-4 text-teal-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                            </svg>
                            Numéro VIN (non modifiable)
                          </label>
                          <div className="bg-white rounded-lg p-3 border border-teal-300">
                            <p className="text-base font-mono text-teal-900 mb-1">{editingCar.vin}</p>
                            {editingCar.vinRemark && (
                              <p className="text-sm text-teal-700 italic">{editingCar.vinRemark}</p>
                            )}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Images Section Card */}
                    <div className="bg-gradient-to-br from-teal-50 to-cyan-50 rounded-2xl p-6 border border-teal-200 shadow-sm">
                      <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
                        <svg className="w-5 h-5 text-teal-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                        </svg>
                        Gestion des images
                      </h3>
                      
                      {existingImages.length > 0 ? (
                        <div className="mb-6">
                          <label className="block text-sm font-medium text-gray-700 mb-3">
                            Images existantes ({existingImages.length})
                          </label>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                            {existingImages.map((imagePath, index) => (
                              <div key={index} className="relative group bg-white rounded-xl p-2 border-2 border-gray-200 hover:border-teal-400 transition-all shadow-sm hover:shadow-md">
                                <Image
                                  src={getImageUrl(imagePath) || '/images/car1.png'}
                                  alt={`Image ${index + 1}`}
                                  width={100}
                                  height={100}
                                  className="w-full h-24 object-cover rounded-lg"
                                  unoptimized
                                />
                                <button
                                  type="button"
                                  onClick={() => removeExistingImage(imagePath)}
                                  className="absolute -top-2 -right-2 bg-red-500 text-white rounded-full p-1.5 hover:bg-red-600 opacity-0 group-hover:opacity-100 transition-all shadow-lg hover:scale-110"
                                  title={t('Supprimer cette image')}
                                >
                                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                                  </svg>
                                </button>
                              </div>
                            ))}
                          </div>
                        </div>
                      ) : (
                        <div className="mb-6 p-4 bg-white/50 rounded-xl border border-gray-200">
                          <p className="text-sm text-gray-500 text-center">{t('Aucune image existante')}</p>
                        </div>
                      )}

                      {/* Images marked for deletion */}
                      {imagesToDelete.length > 0 && (
                        <div className="mb-6 p-4 bg-red-50 rounded-xl border border-red-200">
                          <p className="text-sm font-medium text-red-700 mb-3 flex items-center gap-2">
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                            </svg>
                            Images à supprimer ({imagesToDelete.length})
                          </p>
                          <div className="flex flex-wrap gap-2">
                            {imagesToDelete.map((imagePath, index) => (
                              <button
                                key={index}
                                type="button"
                                onClick={() => restoreExistingImage(imagePath)}
                                className="px-3 py-2 bg-white text-red-700 rounded-lg text-xs hover:bg-red-100 flex items-center gap-2 border border-red-200 transition-all hover:scale-105"
                              >
                                <span>Image {index + 1}</span>
                                <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                                </svg>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="bg-white rounded-xl p-4 border-2 border-dashed border-teal-300 hover:border-teal-400 transition-colors">
                        <label className="block text-sm font-medium text-gray-700 mb-3 flex items-center gap-2">
                          <svg className="w-5 h-5 text-teal-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                          </svg>
                          Ajouter de nouvelles images
                        </label>
                        <input
                          type="file"
                          accept="image/*"
                          multiple
                          onChange={handleImageChange}
                          className="w-full px-4 py-3 border-2 border-gray-200 rounded-lg focus:ring-2 focus:ring-teal-500 focus:border-teal-500 transition-all bg-gray-50 hover:bg-white cursor-pointer"
                        />
                        <p className="text-xs text-gray-500 mt-2 flex items-center gap-1">
                          <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                          </svg>
                          Sélectionnez de nouvelles images à ajouter
                        </p>
                        
                        {/* New Image Previews */}
                        {editImagePreviews.length > 0 && (
                          <div className="mt-4">
                            <p className="text-sm font-medium text-teal-700 mb-3">Nouvelles images ({editImagePreviews.length})</p>
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                              {editImagePreviews.map((preview, index) => (
                                <div key={index} className="relative bg-white rounded-xl p-2 border-2 border-teal-200 hover:border-teal-400 transition-all shadow-sm hover:shadow-md">
                                  <Image
                                    src={preview}
                                    alt={`Nouvelle image ${index + 1}`}
                                    width={100}
                                    height={100}
                                    className="w-full h-24 object-cover rounded-lg"
                                    unoptimized
                                  />
                                  <button
                                    type="button"
                                    onClick={() => removeImagePreview(index)}
                                    className="absolute -top-2 -right-2 bg-red-500 text-white rounded-full p-1.5 hover:bg-red-600 shadow-lg hover:scale-110 transition-all"
                                    title={t('Supprimer cette image')}
                                  >
                                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                                    </svg>
                                  </button>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Action Buttons */}
                    <div className="flex flex-col sm:flex-row gap-3 sm:gap-4 pt-4 border-t border-gray-200 mt-auto">
                      <button
                        onClick={() => handleUpdate((editingCar._id || editingCar.id)!)}
                        disabled={isUpdating}
                        className="w-full sm:flex-1 px-6 py-3 bg-gradient-to-r from-teal-500 to-teal-600 hover:from-teal-600 hover:to-teal-700 text-white rounded-xl font-semibold transition-all shadow-lg hover:shadow-xl disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                      >
                        {isUpdating ? (
                          <>
                            <svg className="animate-spin h-5 w-5" fill="none" viewBox="0 0 24 24">
                              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                            </svg>
                            Mise à jour...
                          </>
                        ) : (
                          <>
                            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                            </svg>
                            Enregistrer les modifications
                          </>
                        )}
                      </button>
                      <button
                        onClick={() => setEditingCar(null)}
                        className="w-full sm:w-auto px-6 py-3 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl font-semibold transition-all border border-gray-300 hover:border-gray-400"
                      >
                        Annuler
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Car Details Modal */}
            {viewingCar && (
              <div className="fixed inset-0 bg-gray-500/60 backdrop-blur-sm flex items-center justify-center z-50 p-3 sm:p-4 animate-fadeIn">
                <div className="bg-white rounded-2xl shadow-2xl max-w-6xl w-full max-h-[90vh] overflow-y-auto mx-3 sm:mx-4 flex flex-col border border-gray-200 animate-slideUp">
                  <div className="flex items-center justify-between mb-6 pb-4 border-b border-gray-200 px-4 sm:px-6 pt-4 sm:pt-6">
                    <h2 className="text-2xl font-bold text-gray-900 font-[var(--font-poppins)]">
                      Détails de la voiture
                    </h2>
                    <button
                      onClick={() => setViewingCar(null)}
                      className="text-gray-400 hover:text-gray-600"
                    >
                      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                      </svg>
                    </button>
                  </div>

                  <div className="flex-1 space-y-6 px-4 sm:px-6 pb-4 sm:pb-6">
                    {/* Main Image with Navigation */}
                    <div className="relative h-64 lg:h-96 rounded-2xl overflow-hidden border border-gray-200">
                      {viewingCar.images && viewingCar.images.length > 0 && getImageUrl(viewingCar.images[selectedImageIndex]) ? (
                        <>
                          <Image
                            src={getImageUrl(viewingCar.images[selectedImageIndex])!}
                            alt={`${viewingCar.brand} ${viewingCar.model}`}
                            fill
                            className="object-cover"
                            unoptimized
                          />
                          {/* Navigation Buttons */}
                          {viewingCar.images.length > 1 && (
                            <>
                              <button
                                onClick={() => setSelectedImageIndex((selectedImageIndex - 1 + viewingCar.images.length) % viewingCar.images.length)}
                                className="absolute left-4 top-1/2 -translate-y-1/2 bg-black/50 hover:bg-black/70 text-white rounded-full p-3 transition-all"
                                aria-label="Image précédente"
                              >
                                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                                </svg>
                              </button>
                              <button
                                onClick={() => setSelectedImageIndex((selectedImageIndex + 1) % viewingCar.images.length)}
                                className="absolute right-4 top-1/2 -translate-y-1/2 bg-black/50 hover:bg-black/70 text-white rounded-full p-3 transition-all"
                                aria-label="Image suivante"
                              >
                                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                                </svg>
                              </button>
                              {/* Image Counter */}
                              <div className="absolute bottom-4 left-1/2 -translate-x-1/2 bg-black/50 text-white px-4 py-2 rounded-full text-sm">
                                {selectedImageIndex + 1} / {viewingCar.images.length}
                              </div>
                            </>
                          )}
                        </>
                      ) : (
                        <div className="w-full h-full bg-gray-200 flex items-center justify-center">
                          <svg className="w-16 h-16 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                          </svg>
                          <span className="ml-2 text-gray-500 text-sm">Aucune image</span>
                        </div>
                      )}
                    </div>

                    {/* Thumbnail Images */}
                    {viewingCar.images && viewingCar.images.length > 1 && viewingCar.images.some(img => getImageUrl(img)) && (
                      <div className="flex gap-3 overflow-x-auto pb-2">
                        {viewingCar.images
                          .filter(img => getImageUrl(img))
                          .map((img: string, index: number) => {
                            const imgUrl = getImageUrl(img);
                            if (!imgUrl) return null;
                            return (
                              <button
                                key={index}
                                onClick={() => setSelectedImageIndex(viewingCar.images.indexOf(img))}
                                className={`relative w-20 h-20 rounded-lg overflow-hidden border-2 flex-shrink-0 transition-all ${
                                  selectedImageIndex === viewingCar.images.indexOf(img)
                                    ? 'border-teal-500 scale-105'
                                    : 'border-gray-200 hover:border-gray-300'
                                }`}
                              >
                                <Image
                                  src={imgUrl}
                                  alt={`${viewingCar.brand} ${viewingCar.model} ${index + 1}`}
                                  fill
                                  className="object-cover"
                                  unoptimized
                                />
                              </button>
                            );
                          })}
                      </div>
                    )}

                    {/* Car Information */}
                    <div className="bg-gray-50 rounded-2xl p-6 space-y-4">
                      <h3 className="text-xl sm:text-2xl md:text-3xl font-bold text-gray-900 font-[var(--font-poppins)]">
                        {viewingCar.brand} {viewingCar.model} {viewingCar.year}
                      </h3>

                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
                        <div className="p-4 bg-white rounded-lg">
                          <p className="text-sm text-gray-600 mb-1">Année</p>
                          <p className="text-lg font-semibold text-gray-900">{viewingCar.year}</p>
                        </div>
                        <div className="p-4 bg-white rounded-lg">
                          <p className="text-sm text-gray-600 mb-1">Kilométrage</p>
                          <p className="text-lg font-semibold text-gray-900">{viewingCar.km.toLocaleString()} km</p>
                        </div>
                        <div className="p-4 bg-white rounded-lg">
                          <p className="text-sm text-gray-600 mb-1">{t('Statut')}</p>
                          <span className={`inline-block px-3 py-1.5 rounded-full text-sm font-bold ${getStatusColor(viewingCar.status)}`}>
                            {getStatusLabel(viewingCar.status)}
                          </span>
                        </div>
                        <div className="p-4 bg-white rounded-lg">
                          <p className="text-sm text-gray-600 mb-1">Prix</p>
                          <p className="text-lg font-semibold text-teal-600">{viewingCar.price.toLocaleString()} {t('DA')}</p>
                        </div>
                      </div>

                      {/* VIN Information - on separate line */}
                      {viewingCar.vin && (
                        <div className="mt-4">
                          <div className="flex items-center gap-2 text-teal-600 font-semibold">
                            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                            </svg>
                            <span className="font-mono text-base">VIN: {viewingCar.vin}</span>
                            {viewingCar.vinRemark && (
                              <span className="text-sm text-teal-700 italic ml-2">({viewingCar.vinRemark})</span>
                            )}
                          </div>
                        </div>
                      )}

                      {/* Additional Information */}
                      {(viewingCar.color || viewingCar.ports || viewingCar.boite || viewingCar.type_gaz || viewingCar.type_enegine || viewingCar.description || viewingCar.accident !== undefined || viewingCar.usedby) && (
                        <div className="mt-6 bg-gradient-to-br from-gray-50 to-gray-100 rounded-xl p-6 border border-gray-200">
                          <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
                            <svg className="w-5 h-5 text-teal-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                            </svg>
                            Informations supplémentaires
                          </h3>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {viewingCar.color && (
                              <div className="bg-white rounded-lg p-3 border border-gray-200">
                                <p className="text-xs text-gray-500 mb-1">Couleur</p>
                                <p className="text-sm font-semibold text-gray-900">{viewingCar.color}</p>
                              </div>
                            )}
                            {viewingCar.ports && (
                              <div className="bg-white rounded-lg p-3 border border-gray-200">
                                <p className="text-xs text-gray-500 mb-1">Nombre de portes</p>
                                <p className="text-sm font-semibold text-gray-900">{viewingCar.ports}</p>
                              </div>
                            )}
                            {viewingCar.boite && (
                              <div className="bg-white rounded-lg p-3 border border-gray-200">
                                <p className="text-xs text-gray-500 mb-1">Boîte de vitesses</p>
                                <p className="text-sm font-semibold text-gray-900">
                                  {viewingCar.boite === 'manuelle' ? 'Manuelle' : viewingCar.boite === 'auto' ? 'Automatique' : 'Semi-automatique'}
                                </p>
                              </div>
                            )}
                            {viewingCar.type_gaz && (
                              <div className="bg-white rounded-lg p-3 border border-gray-200">
                                <p className="text-xs text-gray-500 mb-1">Type de carburant</p>
                                <p className="text-sm font-semibold text-gray-900">
                                  {viewingCar.type_gaz === 'diesel' ? 'Diesel' : viewingCar.type_gaz === 'gaz' ? 'Gaz' : viewingCar.type_gaz === 'essence' ? 'Essence' : 'Électrique'}
                                </p>
                              </div>
                            )}
                            {viewingCar.type_enegine && (
                              <div className="bg-white rounded-lg p-3 border border-gray-200">
                                <p className="text-xs text-gray-500 mb-1">Type de moteur</p>
                                <p className="text-sm font-semibold text-gray-900">{viewingCar.type_enegine}</p>
                              </div>
                            )}
                            {viewingCar.usedby && (
                              <div className="bg-white rounded-lg p-3 border border-gray-200">
                                <p className="text-xs text-gray-500 mb-1">Utilisé par</p>
                                <p className="text-sm font-semibold text-gray-900">{viewingCar.usedby}</p>
                              </div>
                            )}
                            {viewingCar.accident !== undefined && (
                              <div className="bg-white rounded-lg p-3 border border-gray-200">
                                <p className="text-xs text-gray-500 mb-1">Accident</p>
                                <p className="text-sm font-semibold text-gray-900">
                                  {viewingCar.accident ? (
                                    <span className="text-red-600">Oui</span>
                                  ) : (
                                    <span className="text-green-600">Non</span>
                                  )}
                                </p>
                              </div>
                            )}
                            {viewingCar.description && (
                              <div className="md:col-span-2 bg-white rounded-lg p-3 border border-gray-200">
                                <p className="text-xs text-gray-500 mb-1">Description</p>
                                <p className="text-sm text-gray-900 whitespace-pre-wrap">{viewingCar.description}</p>
                              </div>
                            )}
                          </div>
                        </div>
                      )}

                      {viewingCar.createdAt && (
                        <div className="pt-4 border-t border-gray-200">
                          <p className="text-sm text-gray-600">
                            Date de création: {new Date(viewingCar.createdAt).toLocaleDateString('fr-FR')}
                          </p>
                        </div>
                      )}

                      {/* QR Code Section */}
                      {viewingCar.qr && (
                        <div className="mt-6 bg-gradient-to-br from-teal-50 to-cyan-50 rounded-xl p-6 border-2 border-teal-200">
                          <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
                            <svg className="w-5 h-5 text-teal-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v1m6 11h2m-6 0h-2v4m0-11v3m0 0h.01M12 12h4.01M16 20h4M4 12h4m12 0h.01M5 8h2a1 1 0 001-1V5a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1zm12 0h2a1 1 0 001-1V5a1 1 0 00-1-1h-2a1 1 0 00-1 1v2a1 1 0 001 1zM5 20h2a1 1 0 001-1v-2a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1z" />
                            </svg>
                            Code QR de vérification
                          </h3>
                          <div className="flex flex-col items-center gap-3">
                            <div className="bg-white p-3 rounded-lg border-2 border-teal-300">
                              <img 
                                src={viewingCar.qr} 
                                alt="QR Code" 
                                className="w-40 h-40"
                              />
                            </div>
                            <p className="text-xs text-gray-600 text-center">
                              Scannez ce code pour vérifier le statut
                            </p>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Action Buttons - Read-only view, no edit/delete */}
                    <div className="flex flex-col sm:flex-row justify-end gap-3 sm:gap-4 pt-4 border-t border-gray-200 mt-auto">
                      <button
                        onClick={() => setViewingCar(null)}
                        className="w-full sm:w-auto px-6 py-3 bg-teal-500 hover:bg-teal-600 text-white rounded-lg font-semibold transition-colors"
                      >
                        Fermer
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </>
        )}

        {filter !== 'sponsor' && filteredCars.length === 0 && (
          <div className="text-center py-12 bg-white rounded-2xl shadow-lg border border-gray-200">
            <svg className="mx-auto w-16 h-16 text-gray-400 mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16.5a1.5 1.5 0 11-3 0 1.5 1.5 0 013 0zM15 16.5a1.5 1.5 0 11-3 0 1.5 1.5 0 013 0z" />
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 4a1 1 0 00-1 1v10a1 1 0 001 1h1.05a2.5 2.5 0 014.9 0H10a1 1 0 001-1V5a1 1 0 00-1-1H3zM14 7a1 1 0 00-1 1v6.05A2.5 2.5 0 0115.95 16H17a1 1 0 001-1v-5a1 1 0 00-.293-.707l-2-2A1 1 0 0015 7h-1z" />
            </svg>
            <p className="text-gray-600 mb-4">Aucune voiture trouvée</p>
            <Link
              href="/dashboard-seller/add-car"
              className="inline-block px-6 py-3 bg-teal-500 hover:bg-teal-600 text-white rounded-lg font-semibold transition-colors"
            >
              Ajouter votre première voiture
            </Link>
          </div>
        )}
    </div>

      {/* Delete confirmation modal */}
      {carToDelete && (
        <>
          <div
            className="fixed inset-0 z-50 bg-gray-500/60 backdrop-blur-sm"
            onClick={() => {
              if (!deletingCarId) setCarToDelete(null);
            }}
            aria-hidden
          />
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div
              className="w-full max-w-md rounded-2xl border border-gray-200 bg-white shadow-2xl"
              role="dialog"
              aria-modal="true"
              aria-labelledby="delete-car-modal-title"
            >
              <div className="rounded-t-2xl border-b border-gray-200 bg-gradient-to-r from-red-500 to-red-600 p-5">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/20">
                      <svg className="h-6 w-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                      </svg>
                    </div>
                    <h2 id="delete-car-modal-title" className="text-lg font-bold text-white sm:text-xl">
                      {t('Supprimer')}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCarToDelete(null)}
                    disabled={!!deletingCarId}
                    className="rounded-lg p-2 text-white/80 transition-colors hover:bg-white/20 hover:text-white disabled:opacity-50"
                    aria-label={t('Annuler')}
                  >
                    <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                </div>
              </div>

              <div className="p-5 sm:p-6">
                <p className="mb-2 font-semibold text-gray-900">
                  {carToDelete.brand} {carToDelete.model}
                </p>
                <p className="mb-6 text-gray-700">
                  {t('Êtes-vous sûr de vouloir supprimer cette voiture ? Cette action est irréversible.')}
                </p>
                <div className="flex flex-col gap-3 sm:flex-row">
                  <button
                    type="button"
                    onClick={() => void handleDelete(carToDelete._id || carToDelete.id!)}
                    disabled={!!deletingCarId}
                    className="flex-1 rounded-lg bg-gradient-to-r from-red-500 to-red-600 px-6 py-3 font-semibold text-white shadow-md transition-all hover:from-red-600 hover:to-red-700 disabled:opacity-50"
                  >
                    {deletingCarId ? t('Suppression...') : t('Supprimer')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setCarToDelete(null)}
                    disabled={!!deletingCarId}
                    className="rounded-lg bg-gray-200 px-6 py-3 font-semibold text-gray-700 transition-colors hover:bg-gray-300 disabled:opacity-50"
                  >
                    {t('Annuler')}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </>
  );
}
