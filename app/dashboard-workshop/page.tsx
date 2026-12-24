'use client';

import { getApiUrl, safeJsonResponse } from "../../utils/api";
import Link from "next/link";
import { useState, useEffect } from "react";
import { useUser } from "../../contexts/UserContext";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { getImageUrl } from "../../utils/backend";
import { useT } from "../../utils/i18n";
import { useLanguage } from "../../contexts/LanguageContext";

interface Stats {
  pendingAppointments: number;
  totalAppointments: number;
  upcomingAppointments: number;
  appointmentsThisMonth: number;
  acceptedAppointments: number;
}

interface RecentAppointment {
  _id: string;
  id?: string;
  id_owner_car: {
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
  };
  id_car: {
    brand: string;
    model: string;
    year: number;
  };
  date: string;
  time: string;
  status: string;
  createdAt: string;
}

export default function WorkshopDashboardPage() {
  const { user, token, isLoading } = useUser();
  const router = useRouter();
  const t = useT();
  const { language } = useLanguage();
  const [stats, setStats] = useState<Stats>({
    pendingAppointments: 0,
    totalAppointments: 0,
    upcomingAppointments: 0,
    appointmentsThisMonth: 0,
    acceptedAppointments: 0,
  });
  const [recentAppointments, setRecentAppointments] = useState<RecentAppointment[]>([]);
  const [loading, setLoading] = useState(true);


  useEffect(() => {
    const fetchStats = async () => {
      if (!user || !token) return;

      try {
        setLoading(true);
        const res = await fetch(getApiUrl('/api/workshop-stats'), {
          headers: {
            'Authorization': `Bearer ${token}`,
          },
        });

        const contentType = res.headers.get("content-type");
        if (!contentType || !contentType.includes("application/json")) {
          const text = await res.text();
          console.error("Non-JSON response:", text.substring(0, 200));
          setLoading(false);
          return;
        }

        const data = await safeJsonResponse(res);

        if (res.ok && data.ok) {
          setStats(data.stats);
          setRecentAppointments(data.recentAppointments || []);
        }
      } catch (error) {
        console.error('Error fetching stats:', error);
      } finally {
        setLoading(false);
      }
    };

    if (user && token) {
      fetchStats();
    }
  }, [user, token]);

  const formatTimeAgo = (date: string) => {
    const now = new Date();
    const past = new Date(date);
    const diffInSeconds = Math.floor((now.getTime() - past.getTime()) / 1000);

    if (diffInSeconds < 60) return t('Il y a quelques secondes');
    if (diffInSeconds < 3600) return t('Il y a {n} minutes', { n: Math.floor(diffInSeconds / 60) });
    if (diffInSeconds < 86400) return t('Il y a {n} heures', { n: Math.floor(diffInSeconds / 3600) });
    if (diffInSeconds < 604800) return t('Il y a {n} jours', { n: Math.floor(diffInSeconds / 86400) });
    const locale = language === 'ar' ? 'ar-DZ' : language === 'en' ? 'en-US' : 'fr-FR';
    return new Date(date).toLocaleDateString(locale);
  };

  const getStatusLabel = (status: string) => {
    const statusMap: { [key: string]: string } = {
      'en_attente': t('En attente'),
      'accepted': t('Accepté'),
      'refused': t('Refusé'),
    };
    return statusMap[status] || status;
  };

  const getStatusColor = (status: string) => {
    if (status === 'accepted') return 'bg-emerald-100 text-emerald-700';
    if (status === 'refused') return 'bg-red-100 text-red-700';
    return 'bg-amber-100 text-amber-700';
  };

  if (loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <div className="text-center">
          <div className="spinner h-8 w-8 mx-auto" />
          <p className="mt-3 text-sm text-slate-500">{t('Chargement...')}</p>
        </div>
      </div>
    );
  }

  const statsCards = [
    { 
      title: t('Rendez-vous en attente'), 
      value: stats.pendingAppointments.toString(), 
      icon: 'pending', 
      color: 'orange', 
      change: t('{n} au total', { n: stats.totalAppointments }) 
    },
    { 
      title: t('Rendez-vous ce mois'), 
      value: stats.appointmentsThisMonth.toString(), 
      icon: 'check', 
      color: 'green', 
      change: t('{n} acceptés', { n: stats.acceptedAppointments }) 
    },
    { 
      title: t('Rendez-vous à venir'), 
      value: stats.upcomingAppointments.toString(), 
      icon: 'appointment', 
      color: 'blue', 
      change: t('Cette semaine') 
    },
    { 
      title: t('Total rendez-vous'), 
      value: stats.totalAppointments.toString(), 
      icon: 'rating', 
      color: 'purple', 
      change: t('Tous les temps') 
    },
  ];

  return (
    <div className="min-w-0 max-w-full">
      <div className="mb-4">
        <h1 className="text-xl font-semibold text-slate-900">{t('Tableau de bord')}</h1>
        <p className="mt-0.5 text-sm text-slate-500">{t('Bienvenue dans votre espace atelier')}</p>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
        {statsCards.map((stat, index) => {
          const colorMap = {
            orange: {
              bg: 'bg-white',
              border: 'border-slate-200',
              text: 'text-slate-500',
              textBold: 'text-slate-900',
              textLight: 'text-slate-500',
              icon: 'bg-amber-50 text-amber-600',
            },
            green: {
              bg: 'bg-white',
              border: 'border-slate-200',
              text: 'text-slate-500',
              textBold: 'text-slate-900',
              textLight: 'text-slate-500',
              icon: 'bg-emerald-50 text-emerald-600',
            },
            blue: {
              bg: 'bg-white',
              border: 'border-slate-200',
              text: 'text-slate-500',
              textBold: 'text-slate-900',
              textLight: 'text-slate-500',
              icon: 'bg-teal-50 text-teal-600',
            },
            purple: {
              bg: 'bg-white',
              border: 'border-slate-200',
              text: 'text-slate-500',
              textBold: 'text-slate-900',
              textLight: 'text-slate-500',
              icon: 'bg-slate-100 text-slate-600',
            },
          };
          const colorClasses = colorMap[stat.color as keyof typeof colorMap];
          
          return (
            <div key={index} className={`${colorClasses.bg} rounded-xl shadow-sm p-4 border ${colorClasses.border}`}>
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className={`text-xs ${colorClasses.text} font-medium mb-1 truncate`}>{stat.title}</p>
                  <p className={`text-2xl font-semibold tracking-tight ${colorClasses.textBold}`}>{stat.value}</p>
                  <p className={`text-xs ${colorClasses.textLight} mt-1`}>{stat.change}</p>
                </div>
                <div className={`w-10 h-10 shrink-0 ${colorClasses.icon} rounded-lg flex items-center justify-center`}>
                  {stat.icon === 'pending' && (
                    <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
                      <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm1-12a1 1 0 10-2 0v4a1 1 0 00.293.707l2.828 2.829a1 1 0 101.415-1.415L11 9.586V6z" clipRule="evenodd" />
                    </svg>
                  )}
                  {stat.icon === 'check' && (
                    <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
                      <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                    </svg>
                  )}
                  {stat.icon === 'appointment' && (
                    <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
                      <path fillRule="evenodd" d="M6 2a1 1 0 00-1 1v1H4a2 2 0 00-2 2v10a2 2 0 002 2h12a2 2 0 002-2V6a2 2 0 00-2-2h-1V3a1 1 0 10-2 0v1H7V3a1 1 0 00-1-1zm0 5a1 1 0 000 2h8a1 1 0 100-2H6z" clipRule="evenodd" />
                    </svg>
                  )}
                  {stat.icon === 'rating' && (
                    <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
                      <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                    </svg>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Quick Actions */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
        <Link href="/dashboard-workshop/appointments" className={`card-hover p-4 block`}>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 shrink-0 bg-teal-50 text-teal-600 rounded-lg flex items-center justify-center">
              <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M6 2a1 1 0 00-1 1v1H4a2 2 0 00-2 2v10a2 2 0 002 2h12a2 2 0 002-2V6a2 2 0 00-2-2h-1V3a1 1 0 10-2 0v1H7V3a1 1 0 00-1-1zm0 5a1 1 0 000 2h8a1 1 0 100-2H6z" clipRule="evenodd" />
              </svg>
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-slate-900">{t('Rendez-vous')}</h3>
              <p className="text-xs text-slate-500">{t('Voir et accepter les rendez-vous')}</p>
            </div>
          </div>
        </Link>

        <Link href="/dashboard-workshop/today" className={`card-hover p-4 block`}>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 shrink-0 bg-teal-50 text-teal-600 rounded-lg flex items-center justify-center">
              <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M6 2a1 1 0 00-1 1v1H4a2 2 0 00-2 2v10a2 2 0 002 2h12a2 2 0 002-2V6a2 2 0 00-2-2h-1V3a1 1 0 10-2 0v1H7V3a1 1 0 00-1-1zm0 5a1 1 0 000 2h8a1 1 0 100-2H6z" clipRule="evenodd" />
              </svg>
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-slate-900">{t('Liste du jour')}</h3>
              <p className="text-xs text-slate-500">{t("Voir les rendez-vous d'aujourd'hui")}</p>
            </div>
          </div>
        </Link>
      </div>

      {/* Recent Appointments */}
      <div className="card p-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
          <h2 className="text-sm font-semibold text-slate-900">{t('Rendez-vous récents')}</h2>
          <Link href="/dashboard-workshop/appointments" className="text-sm text-teal-600 hover:text-teal-700 font-medium">
            {t('Voir tout')} →
          </Link>
        </div>
        {recentAppointments.length === 0 ? (
          <div className="text-center py-8 text-slate-500">
            <svg className="w-10 h-10 mx-auto mb-2 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
            </svg>
            <p>{t('Aucun rendez-vous récent')}</p>
          </div>
        ) : (
        <div className="space-y-2">
            {recentAppointments.map((appointment) => (
              <div key={appointment._id || appointment.id} className="flex flex-col sm:flex-row items-start sm:items-center gap-3 py-2.5 px-3 rounded-lg hover:bg-slate-50 transition-colors border border-slate-100">
                <div className={`w-9 h-9 shrink-0 rounded-lg flex items-center justify-center ${getStatusColor(appointment.status)}`}>
                  <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M6 2a1 1 0 00-1 1v1H4a2 2 0 00-2 2v10a2 2 0 002 2h12a2 2 0 002-2V6a2 2 0 00-2-2h-1V3a1 1 0 10-2 0v1H7V3a1 1 0 00-1-1zm0 5a1 1 0 000 2h8a1 1 0 100-2H6z" clipRule="evenodd" />
                  </svg>
              </div>
              <div className="flex-1">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 w-full">
                  <div>
                      <p className="text-sm font-semibold text-slate-900">
                        {appointment.id_car?.brand} {appointment.id_car?.model} {appointment.id_car?.year}
                      </p>
                      <p className="text-xs text-slate-500">
                        {appointment.id_owner_car?.firstName} {appointment.id_owner_car?.lastName} • {formatTimeAgo(appointment.createdAt)}
                      </p>
                  </div>
                    <span className={`px-2 py-0.5 rounded-md text-xs font-medium ${getStatusColor(appointment.status)}`}>
                      {getStatusLabel(appointment.status)}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
        )}
      </div>
    </div>
  );
}
