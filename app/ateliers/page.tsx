'use client';

import { getApiUrl, safeJsonResponse } from "../../utils/api";
import Image from "next/image";
import Link from "next/link";
import { useState, useEffect } from "react";
import { getImageUrl } from "../../utils/backend";
import { useT } from "../../utils/i18n";

interface Workshop {
  _id: string;
  id?: string;
  name: string;
  email: string;
  phone: string;
  address: string;
  role: 'mechanic' | 'paint_vehicle' | 'mechanic_paint_inspector';
  certifie?: boolean;
  status?: boolean;
  price_visit_mec?: number;
  price_visit_paint?: number;
}

export default function AteliersPage() {
  const t = useT();
  const [workshops, setWorkshops] = useState<Workshop[]>([]);
  const [loading, setLoading] = useState(true);
  const [workshopImages, setWorkshopImages] = useState<Record<string, string>>({});

  useEffect(() => {
    const fetchWorkshops = async () => {
      try {
        const res = await fetch(getApiUrl('/api/workshop/active'));
        const data = await safeJsonResponse(res);
        
        if (data.ok && data.workshops) {
          setWorkshops(data.workshops);
          
          // Fetch workshop images
          const imagesMap: Record<string, string> = {};
          await Promise.all(
            data.workshops.map(async (workshop: Workshop) => {
              try {
                const imgRes = await fetch(getApiUrl(`/api/user-image/${workshop._id || workshop.id}`));
                if (imgRes.ok) {
                  const imgData = await safeJsonResponse(imgRes);
                  if (imgData.ok && imgData.userImage && imgData.userImage.image) {
                    imagesMap[workshop._id || workshop.id || ''] = imgData.userImage.image;
                  }
                }
              } catch (error) {
                console.error(`Error fetching image for workshop ${workshop._id}:`, error);
              }
            })
          );
          setWorkshopImages(imagesMap);
        }
      } catch (error) {
        console.error('Error fetching workshops:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchWorkshops();
  }, []);

  const getRoleLabel = (role: string) => {
    switch (role) {
      case 'mechanic':
        return t('Mécanique');
      case 'paint_vehicle':
        return t('Peinture véhicule');
      case 'mechanic_paint_inspector':
        return t('Mécanique & Peinture Inspecteur');
      default:
        return role;
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="text-center">
          <div className="spinner mx-auto mb-4"></div>
          <p className="text-slate-600 font-medium">{t('Chargement des ateliers...')}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Header */}
      <header className="bg-white border-b border-slate-200">
        <div className="page-container py-6 sm:py-8">
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 font-[var(--font-poppins)]">
            {t('Ateliers Certifiés')}
          </h1>
          <p className="text-slate-600 mt-2 text-sm sm:text-base">
            {t('Découvrez nos ateliers de vérification agréés')}
          </p>
        </div>
      </header>

      {/* Content */}
      <div className="page-container py-8 sm:py-12">
        {workshops.length === 0 ? (
          <div className="card p-10 sm:p-16 text-center max-w-lg mx-auto">
            <div className="w-16 h-16 bg-slate-100 rounded-full flex items-center justify-center mx-auto mb-4">
              <svg className="w-8 h-8 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
              </svg>
            </div>
            <h2 className="text-xl font-semibold tracking-tight text-slate-900 mb-2">{t('Aucun atelier disponible pour le moment')}</h2>
            <p className="text-sm text-slate-500">{t('Revenez bientôt pour découvrir nos ateliers certifiés.')}</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {workshops.map((workshop) => {
              const workshopImage = workshopImages[workshop._id || workshop.id || ''];
              return (
                <Link
                  key={workshop._id || workshop.id}
                  href={`/workshops/${workshop._id || workshop.id}`}
                  className="card-hover p-5 sm:p-6 block"
                >
                  <div className="flex flex-col">
                    {/* Header with Avatar */}
                    <div className="flex items-center gap-4 mb-4">
                      {workshopImage ? (
                        <div className="relative w-16 h-16 rounded-full overflow-hidden ring-2 ring-slate-200 flex-shrink-0">
                          <Image
                            src={getImageUrl(workshopImage) || '/images/default-avatar.png'}
                            alt={workshop.name}
                            fill
                            className="object-cover"
                            unoptimized
                          />
                        </div>
                      ) : (
                        <div className="w-16 h-16 bg-teal-600 rounded-full flex items-center justify-center text-white text-lg font-semibold flex-shrink-0">
                          {workshop.name.substring(0, 2).toUpperCase()}
                        </div>
                      )}
                      
                      <div className="flex-1 min-w-0">
                        <h3 className="text-lg font-semibold tracking-tight text-slate-900 truncate">
                          {workshop.name}
                        </h3>
                        {workshop.certifie && (
                          <div className="badge-success mt-1">
                            <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20">
                              <path fillRule="evenodd" d="M6.267 3.455a3.066 3.066 0 001.745-.723 3.066 3.066 0 013.976 0 3.066 3.066 0 001.745.723 3.066 3.066 0 012.812 2.812c.051.643.304 1.254.723 1.745a3.066 3.066 0 010 3.976 3.066 3.066 0 00-.723 1.745 3.066 3.066 0 01-2.812 2.812 3.066 3.066 0 00-1.745.723 3.066 3.066 0 01-3.976 0 3.066 3.066 0 00-1.745-.723 3.066 3.066 0 01-2.812-2.812 3.066 3.066 0 00-.723-1.745 3.066 3.066 0 010-3.976 3.066 3.066 0 00.723-1.745 3.066 3.066 0 012.812-2.812zm7.44 5.252a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                            </svg>
                            {t('Certifié')}
                          </div>
                        )}
                      </div>
                    </div>
                    
                    {/* Role Badge */}
                    <div className="mb-4">
                      <span className="inline-flex items-center rounded-md bg-teal-50 px-2.5 py-1 text-xs font-semibold text-teal-700 ring-1 ring-inset ring-teal-600/20">
                        {getRoleLabel(workshop.role)}
                      </span>
                    </div>
                    
                    {/* Address */}
                    <div className="flex items-start gap-2 text-sm text-slate-600 mb-4">
                      <svg className="w-4 h-4 text-slate-400 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                      </svg>
                      <span className="line-clamp-2">{workshop.address}</span>
                    </div>
                    
                    {/* Prices */}
                    <div className="space-y-2 mb-4">
                      {workshop.price_visit_mec && (
                        <div className="flex items-center justify-between text-sm">
                          <span className="text-slate-600">{t('Vérification mécanique:')}</span>
                          <span className="font-semibold text-teal-700">{workshop.price_visit_mec} DA</span>
                        </div>
                      )}
                      {workshop.price_visit_paint && (
                        <div className="flex items-center justify-between text-sm">
                          <span className="text-slate-600">{t('Vérification peinture:')}</span>
                          <span className="font-semibold text-teal-700">{workshop.price_visit_paint} DA</span>
                        </div>
                      )}
                    </div>
                    
                    {/* Contact Info */}
                    <div className="space-y-2 mb-5 pt-4 border-t border-slate-200">
                      <div className="flex items-center gap-2 text-sm text-slate-600">
                        <svg className="w-4 h-4 text-slate-400 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                        </svg>
                        <span className="truncate">{workshop.email}</span>
                      </div>
                      <div className="flex items-center gap-2 text-sm text-slate-600">
                        <svg className="w-4 h-4 text-slate-400 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
                        </svg>
                        <span>{workshop.phone}</span>
                      </div>
                    </div>
                    
                    {/* View Profile Button */}
                    <button className="btn-primary w-full">
                      {t('Voir le profil')}
                    </button>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
