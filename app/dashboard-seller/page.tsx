'use client';

import { getApiUrl, safeJsonResponse } from "../../utils/api";
import Link from "next/link";
import { useState, useEffect } from "react";
import { useUser } from "../../contexts/UserContext";
import { useRouter } from "next/navigation";
import { useT } from "../../utils/i18n";
import { useLanguage } from "../../contexts/LanguageContext";

interface Stats {
  activeCars: number;
  totalCars: number;
  unreadNotifications: number;
  totalNotifications: number;
  totalAppointments: number;
  upcomingAppointments: number;
}

interface RecentAppointment {
  _id: string;
  id?: string;
  id_workshop: {
    name: string;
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

interface RecentNotification {
  _id: string;
  id?: string;
  id_sender: {
    name?: string;
    firstName?: string;
    lastName?: string;
  };
  message: string;
  type: string;
  createdAt: string;
}

export default function DashboardSellerPage() {
  const t = useT();
  const router = useRouter();
  const { user, token, isLoading: userLoading } = useUser();
  const { language } = useLanguage();
  const [stats, setStats] = useState<Stats>({
    activeCars: 0,
    totalCars: 0,
    unreadNotifications: 0,
    totalNotifications: 0,
    totalAppointments: 0,
    upcomingAppointments: 0,
  });
  const [recentAppointments, setRecentAppointments] = useState<RecentAppointment[]>([]);
  const [recentNotifications, setRecentNotifications] = useState<RecentNotification[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchStats = async () => {
      if (!user || !token) return;

      try {
        setLoading(true);
        const res = await fetch(getApiUrl('/api/seller-stats'), {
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
          setRecentNotifications(data.recentNotifications || []);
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
    return new Date(date).toLocaleDateString(language === 'ar' ? 'ar' : language === 'en' ? 'en-US' : 'fr-FR');
  };

  if (userLoading || loading) {
    return (
      <div className="max-w-full overflow-x-hidden bg-slate-50 flex items-center justify-center min-h-[60vh]">
        <div className="text-center">
          <div className="spinner mx-auto" />
          <p className="mt-4 text-slate-600">{t('Chargement...')}</p>
        </div>
      </div>
    );
  }

  const statsCards = [
    { 
      title: t('Véhicules Actifs'), 
      value: stats.activeCars.toString(), 
      icon: 'car', 
      color: 'blue', 
      change: t('{n} au total', { n: stats.totalCars }) 
    },
    { 
      title: t('Messages'), 
      value: stats.unreadNotifications.toString(), 
      icon: 'message', 
      color: 'purple', 
      change: t('{n} messages', { n: stats.totalNotifications }) 
    },
    { 
      title: t('Rendez-vous'), 
      value: stats.totalAppointments.toString(), 
      icon: 'appointment', 
      color: 'orange', 
      change: t('{n} à venir', { n: stats.upcomingAppointments }) 
    },
    { 
      title: t('Véhicules Total'), 
      value: stats.totalCars.toString(), 
      icon: 'car', 
      color: 'green', 
      change: t('{n} actifs', { n: stats.activeCars }) 
    },
  ];

  // Combine recent appointments and notifications for activity feed
  const recentActivity = [
    ...recentAppointments.map(apt => ({
      type: 'appointment' as const,
      car: `${apt.id_car?.brand} ${apt.id_car?.model} ${apt.id_car?.year}`,
      time: formatTimeAgo(apt.createdAt),
      user: apt.id_workshop?.name || t('Atelier'),
      status: apt.status,
    })),
    ...recentNotifications.filter(notif => notif.type !== 'other').map(notif => ({
      type: 'message' as const,
      car: '',
      time: formatTimeAgo(notif.createdAt),
      user: notif.id_sender?.name || 
            (notif.id_sender?.firstName && notif.id_sender?.lastName 
              ? `${notif.id_sender.firstName} ${notif.id_sender.lastName}` 
              : t('Utilisateur')),
      message: notif.message,
    })),
  ].sort((a, b) => {
    // Sort by time (most recent first)
    const timeA = a.time.includes('secondes') ? 0 : 
                  a.time.includes('minutes') ? 1 : 
                  a.time.includes('heures') ? 2 : 3;
    const timeB = b.time.includes('secondes') ? 0 : 
                  b.time.includes('minutes') ? 1 : 
                  b.time.includes('heures') ? 2 : 3;
    return timeA - timeB;
  }).slice(0, 5);

  return (
    <div className="max-w-full overflow-x-hidden bg-slate-50">
      <div className="mb-4">
        <h1 className="text-xl font-semibold text-slate-900">{t('Tableau de bord')}</h1>
        <p className="mt-0.5 text-sm text-slate-500">{t('Bienvenue dans votre espace vendeur')}</p>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-4 mb-4">
        {statsCards.map((stat, index) => {
          const colorMap = {
            blue: {
              bg: 'bg-teal-50',
              border: 'border-teal-200/50',
              text: 'text-teal-700',
              textBold: 'text-teal-900',
              textLight: 'text-teal-600',
              icon: 'bg-teal-600',
            },
            green: {
              bg: 'bg-emerald-50',
              border: 'border-emerald-200/50',
              text: 'text-emerald-700',
              textBold: 'text-emerald-900',
              textLight: 'text-emerald-600',
              icon: 'bg-emerald-600',
            },
            purple: {
              bg: 'bg-teal-50',
              border: 'border-teal-200/50',
              text: 'text-teal-700',
              textBold: 'text-teal-900',
              textLight: 'text-teal-600',
              icon: 'bg-teal-600',
            },
            orange: {
              bg: 'bg-amber-50',
              border: 'border-amber-200/50',
              text: 'text-amber-700',
              textBold: 'text-amber-900',
              textLight: 'text-amber-600',
              icon: 'bg-amber-600',
            },
          };
          const colorClasses = colorMap[stat.color as keyof typeof colorMap];
          
          return (
            <div key={index} className={`${colorClasses.bg} rounded-xl shadow-sm p-4 border ${colorClasses.border} hover:shadow-md transition-all duration-300 hover:-translate-y-0.5`}>
              <div className="flex items-center justify-between">
                <div>
                  <p className={`text-sm ${colorClasses.text} font-medium mb-2`}>{stat.title}</p>
                  <p className={`text-2xl font-bold ${colorClasses.textBold} font-[var(--font-poppins)]`}>{stat.value}</p>
                  <p className={`text-xs ${colorClasses.textLight} mt-2`}>{stat.change}</p>
                </div>
                <div className={`w-10 h-10 ${colorClasses.icon} rounded-xl flex items-center justify-center shadow-sm`}>
                  {stat.icon === 'car' && (
                    <svg className="w-5 h-5 text-white" fill="currentColor" viewBox="0 0 20 20">
                      <path d="M8 16.5a1.5 1.5 0 11-3 0 1.5 1.5 0 013 0zM15 16.5a1.5 1.5 0 11-3 0 1.5 1.5 0 013 0z" />
                      <path d="M3 4a1 1 0 00-1 1v10a1 1 0 001 1h1.05a2.5 2.5 0 014.9 0H10a1 1 0 001-1V5a1 1 0 00-1-1H3zM14 7a1 1 0 00-1 1v6.05A2.5 2.5 0 0115.95 16H17a1 1 0 001-1v-5a1 1 0 00-.293-.707l-2-2A1 1 0 0015 7h-1z" />
                    </svg>
                  )}
                  {stat.icon === 'message' && (
                    <svg className="w-5 h-5 text-white" fill="currentColor" viewBox="0 0 20 20">
                      <path d="M2 5a2 2 0 012-2h7a2 2 0 012 2v4a2 2 0 01-2 2H9l-3 3v-3H4a2 2 0 01-2-2V5z" />
                      <path d="M15 7v2a4 4 0 01-4 4H9.828l-1.766 1.767c.28.149.599.233.938.233h2l3 3v-3h2a2 2 0 002-2V9a2 2 0 00-2-2h-1z" />
                    </svg>
                  )}
                  {stat.icon === 'appointment' && (
                    <svg className="w-5 h-5 text-white" fill="currentColor" viewBox="0 0 20 20">
                      <path fillRule="evenodd" d="M6 2a1 1 0 00-1 1v1H4a2 2 0 00-2 2v10a2 2 0 002 2h12a2 2 0 002-2V6a2 2 0 00-2-2h-1V3a1 1 0 10-2 0v1H7V3a1 1 0 00-1-1zm0 5a1 1 0 000 2h8a1 1 0 100-2H6z" clipRule="evenodd" />
                    </svg>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Quick Actions */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-4 mb-4">
        <Link href="/dashboard-seller/add-car" className="card-hover p-4 transition-all">
          <div className="flex items-center gap-4">
            <div className="w-10 h-10 bg-teal-600 rounded-xl flex items-center justify-center">
              <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
              </svg>
            </div>
            <div>
              <h3 className="text-lg font-semibold text-slate-900 font-[var(--font-poppins)]">{t('Ajouter une voiture')}</h3>
              <p className="text-sm text-slate-600">{t('Publiez un nouveau véhicule')}</p>
            </div>
          </div>
        </Link>

        <Link href="/dashboard-seller/my-cars" className="card-hover p-4 transition-all">
          <div className="flex items-center gap-4">
            <div className="w-10 h-10 bg-teal-600 rounded-xl flex items-center justify-center">
              <svg className="w-5 h-5 text-white" fill="currentColor" viewBox="0 0 20 20">
                <path d="M8 16.5a1.5 1.5 0 11-3 0 1.5 1.5 0 013 0zM15 16.5a1.5 1.5 0 11-3 0 1.5 1.5 0 013 0z" />
                <path d="M3 4a1 1 0 00-1 1v10a1 1 0 001 1h1.05a2.5 2.5 0 014.9 0H10a1 1 0 001-1V5a1 1 0 00-1-1H3zM14 7a1 1 0 00-1 1v6.05A2.5 2.5 0 0115.95 16H17a1 1 0 001-1v-5a1 1 0 00-.293-.707l-2-2A1 1 0 0015 7h-1z" />
              </svg>
            </div>
            <div>
              <h3 className="text-lg font-semibold text-slate-900 font-[var(--font-poppins)]">{t('Mes voitures')}</h3>
              <p className="text-sm text-slate-600">{t('Gérez vos annonces')}</p>
            </div>
          </div>
        </Link>

        <Link href="/dashboard-seller/appointments" className="card-hover p-4 transition-all">
          <div className="flex items-center gap-4">
            <div className="w-10 h-10 bg-teal-600 rounded-xl flex items-center justify-center">
              <svg className="w-5 h-5 text-white" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M6 2a1 1 0 00-1 1v1H4a2 2 0 00-2 2v10a2 2 0 002 2h12a2 2 0 002-2V6a2 2 0 00-2-2h-1V3a1 1 0 10-2 0v1H7V3a1 1 0 00-1-1zm0 5a1 1 0 000 2h8a1 1 0 100-2H6z" clipRule="evenodd" />
              </svg>
            </div>
            <div>
              <h3 className="text-lg font-semibold text-slate-900 font-[var(--font-poppins)]">{t('Rendez-vous')}</h3>
              <p className="text-sm text-slate-600">{t('Voir les demandes')}</p>
            </div>
          </div>
        </Link>
      </div>

      {/* Recent Activity */}
      <div className="card p-4">
        <h2 className="text-xl font-semibold text-slate-900 mb-4 font-[var(--font-poppins)]">{t('Activité récente')}</h2>
        {recentActivity.length === 0 ? (
          <div className="text-center py-6 text-slate-500">
            <svg className="w-10 h-10 mx-auto mb-3 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <p>{t('Aucune activité récente')}</p>
          </div>
        ) : (
          <div className="space-y-4">
            {recentActivity.map((activity, index) => (
              <div key={index} className="flex flex-col sm:flex-row items-start sm:items-center gap-3 sm:gap-4 p-4 rounded-xl hover:bg-slate-50 transition-colors border border-slate-100">
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                  activity.type === 'appointment' ? 'bg-amber-100' : 'bg-teal-100'
                }`}>
                  {activity.type === 'appointment' && (
                    <svg className="w-6 h-6 text-amber-600" fill="currentColor" viewBox="0 0 20 20">
                      <path fillRule="evenodd" d="M6 2a1 1 0 00-1 1v1H4a2 2 0 00-2 2v10a2 2 0 002 2h12a2 2 0 002-2V6a2 2 0 00-2-2h-1V3a1 1 0 10-2 0v1H7V3a1 1 0 00-1-1zm0 5a1 1 0 000 2h8a1 1 0 100-2H6z" clipRule="evenodd" />
                    </svg>
                  )}
                  {activity.type === 'message' && (
                    <svg className="w-6 h-6 text-teal-600" fill="currentColor" viewBox="0 0 20 20">
                      <path d="M2 5a2 2 0 012-2h7a2 2 0 012 2v4a2 2 0 01-2 2H9l-3 3v-3H4a2 2 0 01-2-2V5z" />
                    </svg>
                  )}
                </div>
                <div className="flex-1">
                  {activity.type === 'appointment' && (
                    <p className="font-semibold text-slate-900">
                      {t('Rendez-vous avec {user} pour {car}', { user: activity.user, car: activity.car })}
                    </p>
                  )}
                  {activity.type === 'message' && (
                    <p className="font-semibold text-slate-900">
                      {activity.user}: {activity.message}
                    </p>
                  )}
                  <p className="text-sm text-slate-500">{activity.time}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
