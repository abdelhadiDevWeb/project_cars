'use client';

import { getApiUrl, safeJsonResponse } from "../../../utils/api";
import { useState, useEffect } from "react";
import { useUser } from "../../../contexts/UserContext";
import { useT } from "../../../utils/i18n";

interface Stats {
  activeCars: number;
  totalCars: number;
  soldCars: number;
  unreadNotifications: number;
  totalNotifications: number;
  totalAppointments: number;
  upcomingAppointments: number;
  averagePrice: number;
  conversionRate: number;
}

interface TopCar {
  _id: string;
  id?: string;
  brand: string;
  model: string;
  year: number;
  status: string;
  name: string;
}

export default function StatisticsPage() {
  const { user, token } = useUser();
  const t = useT();
  const [timeRange, setTimeRange] = useState('month');
  const [stats, setStats] = useState<Stats>({
    activeCars: 0,
    totalCars: 0,
    soldCars: 0,
    unreadNotifications: 0,
    totalNotifications: 0,
    totalAppointments: 0,
    upcomingAppointments: 0,
    averagePrice: 0,
    conversionRate: 0,
  });
  const [topCars, setTopCars] = useState<TopCar[]>([]);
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
          setTopCars(data.topCars || []);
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
  }, [user, token, timeRange]);

  if (loading) {
    return (
      <div className="max-w-full overflow-x-hidden flex items-center justify-center min-h-[60vh]">
        <div className="text-center">
          <div className="spinner mx-auto" />
          <p className="mt-4 text-slate-600">{t('Chargement...')}</p>
        </div>
      </div>
    );
  }

  const getStatusLabel = (status: string) => {
    const statusMap: { [key: string]: string } = {
      'actif': 'Active',
      'sold': 'Vendue',
      'en_attente': 'En attente',
      'no_proccess': 'Non traité',
    };
    return statusMap[status] || status;
  };

  const getStatusColor = (status: string) => {
    if (status === 'sold') return 'bg-emerald-50 text-emerald-700';
    if (status === 'actif') return 'bg-teal-50 text-teal-700';
    return 'bg-slate-100 text-slate-700';
  };

  return (
    <div className="max-w-full overflow-x-hidden min-w-0">
      <div className="mb-4 flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold text-slate-900">{t('Statistiques')}</h1>
          <p className="mt-0.5 text-sm text-slate-500">{t('Analysez vos performances de vente')}</p>
        </div>
        <div className="inline-flex gap-1 rounded-lg border border-slate-200 bg-white p-1 w-full sm:w-auto shadow-sm">
          {['week', 'month', 'year'].map((range) => (
            <button
              key={range}
              onClick={() => setTimeRange(range)}
              className={`flex-1 sm:flex-none px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                timeRange === range
                  ? 'bg-teal-600 text-white'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              {range === 'week' ? t('Semaine') : range === 'month' ? t('Mois') : t('Année')}
            </button>
          ))}
        </div>
      </div>

        {/* Stats Overview */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 mb-4">
          <div className="card p-4">
            <div className="flex items-center justify-between mb-1">
            <p className="text-xs text-slate-500 font-medium">{t('Véhicules Actifs')}</p>
              <svg className="w-7 h-7 p-1.5 rounded-lg bg-teal-50 text-teal-600" fill="currentColor" viewBox="0 0 20 20">
              <path d="M8 16.5a1.5 1.5 0 11-3 0 1.5 1.5 0 013 0zM15 16.5a1.5 1.5 0 11-3 0 1.5 1.5 0 013 0z" />
              <path d="M3 4a1 1 0 00-1 1v10a1 1 0 001 1h1.05a2.5 2.5 0 014.9 0H10a1 1 0 001-1V5a1 1 0 00-1-1H3zM14 7a1 1 0 00-1 1v6.05A2.5 2.5 0 0115.95 16H17a1 1 0 001-1v-5a1 1 0 00-.293-.707l-2-2A1 1 0 0015 7h-1z" />
              </svg>
            </div>
          <p className={`text-2xl font-semibold tracking-tight text-slate-900`}>{stats.activeCars}</p>
          <p className="text-xs text-slate-500 mt-0.5">{stats.totalCars} {t('au total')}</p>
          </div>

          <div className="card p-4">
            <div className="flex items-center justify-between mb-1">
              <p className="text-xs text-slate-500 font-medium">{t('Messages')}</p>
              <svg className="w-7 h-7 p-1.5 rounded-lg bg-teal-50 text-teal-600" fill="currentColor" viewBox="0 0 20 20">
                <path d="M2 5a2 2 0 012-2h7a2 2 0 012 2v4a2 2 0 01-2 2H9l-3 3v-3H4a2 2 0 01-2-2V5z" />
                <path d="M15 7v2a4 4 0 01-4 4H9.828l-1.766 1.767c.28.149.599.233.938.233h2l3 3v-3h2a2 2 0 002-2V9a2 2 0 00-2-2h-1z" />
              </svg>
            </div>
          <p className={`text-2xl font-semibold tracking-tight text-slate-900`}>{stats.unreadNotifications}</p>
          <p className="text-xs text-slate-500 mt-0.5">{stats.totalNotifications} {t('messages au total')}</p>
          </div>

          <div className="card p-4">
            <div className="flex items-center justify-between mb-1">
              <p className="text-xs text-slate-500 font-medium">{t('Ventes')}</p>
              <svg className="w-7 h-7 p-1.5 rounded-lg bg-emerald-50 text-emerald-600" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
              </svg>
            </div>
          <p className={`text-2xl font-semibold tracking-tight text-slate-900`}>{stats.soldCars}</p>
            <p className="text-xs text-slate-500 mt-0.5">{t('Taux de conversion')}: {stats.conversionRate}%</p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        {/* Top Cars */}
          <div className="card p-4">
          <h2 className="text-sm font-semibold text-slate-900 mb-3">{t('Vos véhicules')}</h2>
          {topCars.length === 0 ? (
            <div className="text-center py-6 text-slate-500">
              <svg className="w-10 h-10 mx-auto mb-3 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16.5a1.5 1.5 0 11-3 0 1.5 1.5 0 013 0zM15 16.5a1.5 1.5 0 11-3 0 1.5 1.5 0 013 0z" />
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 4a1 1 0 00-1 1v10a1 1 0 001 1h1.05a2.5 2.5 0 014.9 0H10a1 1 0 001-1V5a1 1 0 00-1-1H3zM14 7a1 1 0 00-1 1v6.05A2.5 2.5 0 0115.95 16H17a1 1 0 001-1v-5a1 1 0 00-.293-.707l-2-2A1 1 0 0015 7h-1z" />
              </svg>
              <p>{t('Aucun véhicule trouvé')}</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 -mx-4">
              {topCars.map((car, index) => (
                <div key={car._id || car.id} className="flex flex-col sm:flex-row items-start sm:items-center gap-2 sm:gap-3 py-2.5 px-4 hover:bg-slate-50 transition-colors">
                  <div className="w-8 h-8 bg-teal-50 text-teal-700 ring-1 ring-inset ring-teal-600/20 rounded-lg flex items-center justify-center text-xs font-semibold flex-shrink-0">
                    #{index + 1}
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="text-sm font-medium text-slate-900 truncate">{car.name}</h3>
                    <div className="flex gap-4 text-xs text-slate-500">
                      <span>{t('Année')}: {car.year}</span>
                    </div>
                  </div>
                  <span className={`px-2 py-0.5 rounded-md text-xs font-semibold ${getStatusColor(car.status)}`}>
                    {getStatusLabel(car.status)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Additional Stats */}
        <div className="space-y-3">
          <div className="card p-4">
            <h3 className="text-xs font-medium text-slate-500 mb-1">{t('Rendez-vous')}</h3>
            <p className={`text-2xl font-semibold tracking-tight text-teal-600`}>{stats.totalAppointments}</p>
            <p className="text-xs text-slate-500 mt-0.5">{t('Total des rendez-vous')}</p>
            <p className="text-xs text-teal-600 mt-1">{stats.upcomingAppointments} {t('à venir')}</p>
          </div>

          <div className="card p-4">
            <h3 className="text-xs font-medium text-slate-500 mb-1">{t('Taux de conversion')}</h3>
            <p className={`text-2xl font-semibold tracking-tight text-emerald-600`}>{stats.conversionRate}%</p>
            <p className="text-xs text-slate-500 mt-0.5">{t('Véhicules vendus / Total')}</p>
          </div>

          {stats.averagePrice > 0 && (
          <div className="card p-4">
            <h3 className="text-xs font-medium text-slate-500 mb-1">{t('Prix moyen')}</h3>
              <p className={`text-2xl font-semibold tracking-tight text-amber-600`}>
                {(stats.averagePrice / 1000000).toFixed(2)}M {t('DA')}
              </p>
            <p className="text-xs text-slate-500 mt-0.5">{t('Par véhicule vendu')}</p>
            </div>
          )}
          </div>
        </div>
    </div>
  );
}
