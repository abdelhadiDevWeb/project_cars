'use client';

import { getApiUrl, safeJsonResponse } from "../../../utils/api";
import { useState, useEffect } from "react";
import { useUser } from "../../../contexts/UserContext";
import { useT } from "../../../utils/i18n";
import { useLanguage } from "../../../contexts/LanguageContext";

interface Facture {
  _id: string;
  id?: string;
  id_user: {
    _id: string;
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
  };
  service: 'mécanique' | 'vérification peinture' | 'mécanique & peinture';
  total: number;
  date: string;
  createdAt: string;
}

export default function FacturesPage() {
  const { user, token } = useUser();
  const t = useT();
  const { language } = useLanguage();
  const [factures, setFactures] = useState<Facture[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const fetchFactures = async () => {
      if (!user || !token) return;

      try {
        setLoading(true);
        setError('');
        const res = await fetch(getApiUrl('/api/facture'), {
          headers: {
            'Authorization': `Bearer ${token}`,
          },
        });

        const contentType = res.headers.get("content-type");
        if (!contentType || !contentType.includes("application/json")) {
          const text = await res.text();
          console.error("Non-JSON response:", text.substring(0, 200));
          setError(t("Erreur serveur: réponse invalide"));
          setLoading(false);
          return;
        }

        const data = await safeJsonResponse(res);

        if (res.ok && data.ok) {
          setFactures(data.factures || []);
        } else {
          setError(data?.message || t("Erreur lors du chargement des factures"));
        }
      } catch (error) {
        console.error('Error fetching factures:', error);
        setError(t("Erreur de connexion. Veuillez réessayer."));
      } finally {
        setLoading(false);
      }
    };

    if (user && token) {
      fetchFactures();
    }
  }, [user, token]);

  const handlePrint = (facture: Facture) => {
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;
    const locale = language === 'ar' ? 'ar-DZ' : language === 'en' ? 'en-US' : 'fr-FR';

    const printContent = `
      <!DOCTYPE html>
      <html>
        <head>
          <title>Facture #${facture._id}</title>
          <style>
            body {
              font-family: Arial, sans-serif;
              padding: 40px;
              max-width: 800px;
              margin: 0 auto;
            }
            .header {
              text-align: center;
              border-bottom: 3px solid #333;
              padding-bottom: 20px;
              margin-bottom: 30px;
            }
            .header h1 {
              margin: 0;
              color: #333;
            }
            .info-section {
              display: flex;
              justify-content: space-between;
              margin-bottom: 30px;
            }
            .info-box {
              flex: 1;
            }
            .info-box h3 {
              margin-top: 0;
              color: #555;
              border-bottom: 2px solid #ddd;
              padding-bottom: 10px;
            }
            .info-box p {
              margin: 5px 0;
              color: #666;
            }
            .facture-details {
              margin: 30px 0;
            }
            .facture-table {
              width: 100%;
              border-collapse: collapse;
              margin-top: 20px;
            }
            .facture-table th,
            .facture-table td {
              padding: 12px;
              text-align: left;
              border-bottom: 1px solid #ddd;
            }
            .facture-table th {
              background-color: #f5f5f5;
              font-weight: bold;
              color: #333;
            }
            .total-section {
              margin-top: 30px;
              text-align: right;
              padding-top: 20px;
              border-top: 2px solid #333;
            }
            .total-amount {
              font-size: 24px;
              font-weight: bold;
              color: #333;
              margin-top: 10px;
            }
            .footer {
              margin-top: 50px;
              text-align: center;
              color: #999;
              font-size: 12px;
            }
            @media print {
              body {
                padding: 20px;
              }
              .no-print {
                display: none;
              }
            }
          </style>
        </head>
        <body>
          <div class="header">
            <h1>${t('FACTURE')}</h1>
            <p>${t('CarSure DZ')}</p>
          </div>
          
          <div class="info-section">
            <div class="info-box">
              <h3>${t('Atelier')}</h3>
              <p><strong>${user?.name || 'Atelier'}</strong></p>
              <p>${user?.email || ''}</p>
              <p>${user?.phone || ''}</p>
              <p>${user?.adr || ''}</p>
            </div>
            <div class="info-box">
              <h3>${t('Client')}</h3>
              <p><strong>${facture.id_user.firstName} ${facture.id_user.lastName}</strong></p>
              <p>${facture.id_user.email}</p>
              <p>${facture.id_user.phone}</p>
            </div>
          </div>

          <div class="facture-details">
            <p><strong>${t('Date')}:</strong> ${new Date(facture.date).toLocaleDateString(locale, {
              day: 'numeric',
              month: 'long',
              year: 'numeric'
            })}</p>
            <p><strong>${t('Numéro de facture')}:</strong> #${facture._id.substring(0, 8).toUpperCase()}</p>
          </div>

          <table class="facture-table">
            <thead>
              <tr>
                <th>${t('Description')}</th>
                <th style="text-align: right;">${t('Montant')}</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>${facture.service}</td>
                <td style="text-align: right;">${facture.total.toLocaleString()} ${t('DA')}</td>
              </tr>
            </tbody>
          </table>

          <div class="total-section">
            <p><strong>${t('Total')}:</strong></p>
            <div class="total-amount">${facture.total.toLocaleString()} ${t('DA')}</div>
          </div>

          <div class="footer">
            <p>${t('Merci pour votre confiance!')}</p>
            <p>${t('CarSure DZ - Votre plateforme de confiance')}</p>
          </div>
        </body>
      </html>
    `;

    printWindow.document.write(printContent);
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => {
      printWindow.print();
    }, 250);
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

  return (
    <div className="min-w-0 max-w-full">
      <div className="mb-4">
        <h1 className={`text-xl font-semibold text-slate-900 flex flex-wrap items-center gap-2`}>
          <svg className="w-5 h-5 text-teal-600 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
          </svg>
          {t('Mes Factures')}
        </h1>
        <p className="mt-0.5 text-sm text-slate-500">{t('Gérez et imprimez toutes vos factures')}</p>
      </div>

      {error && (
        <div className="mb-4 bg-red-50 border border-red-200 text-red-700 text-sm px-3 py-2.5 rounded-lg flex items-center justify-between" role="alert">
          <span>{error}</span>
          <button onClick={() => setError('')} className="text-red-700 hover:text-red-900">
            <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
              <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
            </svg>
          </button>
        </div>
      )}

      {factures.length === 0 ? (
        <div className="card p-4 text-center">
          <svg className="w-10 h-10 mx-auto mb-3 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
          </svg>
          <p className="text-sm font-medium text-slate-500">{t('Aucune facture pour le moment')}</p>
          <p className="text-sm text-slate-400 mt-2">{t('Les factures seront créées automatiquement lors de la finalisation des vérifications')}</p>
        </div>
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto -webkit-overflow-scrolling-touch">
            <table className="w-full min-w-[640px]">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="px-3 py-2.5 text-left text-xs font-semibold uppercase tracking-wide">{t('Date')}</th>
                  <th className="px-3 py-2.5 text-left text-xs font-semibold uppercase tracking-wide">{t('Client')}</th>
                  <th className="px-3 py-2.5 text-left text-xs font-semibold uppercase tracking-wide">{t('Service')}</th>
                  <th className="px-3 py-2.5 text-right text-xs font-semibold uppercase tracking-wide">{t('Total')}</th>
                  <th className="px-3 py-2.5 text-center text-xs font-semibold uppercase tracking-wide">{t('Actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {factures.map((facture) => (
                  <tr key={facture._id || facture.id} className="hover:bg-slate-50 transition-colors">
                    <td className="px-3 py-2.5 whitespace-nowrap text-xs text-slate-700">
                      {new Date(facture.date).toLocaleDateString(language === 'ar' ? 'ar-DZ' : language === 'en' ? 'en-US' : 'fr-FR', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric'
                      })}
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <div>
                        <p className="text-sm font-medium text-slate-900">
                          {facture.id_user.firstName} {facture.id_user.lastName}
                        </p>
                        <p className="text-xs text-slate-500">{facture.id_user.email}</p>
                      </div>
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <span className={`px-2 py-0.5 rounded-md text-xs font-semibold ${
                        facture.service === 'mécanique'
                          ? 'bg-teal-50 text-teal-700'
                          : facture.service === 'vérification peinture'
                          ? 'bg-amber-50 text-amber-700'
                          : 'bg-slate-100 text-slate-700'
                      }`}>
                        {facture.service}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap text-right">
                      <p className="text-sm font-semibold text-slate-900">
                        {facture.total.toLocaleString()} {t('DA')}
                      </p>
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap text-center">
                      <button
                        onClick={() => handlePrint(facture)}
                        className="btn-primary w-full sm:w-auto px-3 py-1.5 text-xs mx-auto"
                      >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" />
                        </svg>
                        {t('Imprimer')}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
