'use client';

import Link from 'next/link';
import { useT } from '../../utils/i18n';

const CONTACT_EMAIL =
  process.env.NEXT_PUBLIC_CONTACT_EMAIL || 'contact@carsure.dz';
const CONTACT_PHONE =
  process.env.NEXT_PUBLIC_CONTACT_PHONE || '+213 555 00 00 00';

export default function ContactPage() {
  const t = useT();

  const cards = [
    {
      label: t('CONTACT_EMAIL_LABEL'),
      value: CONTACT_EMAIL,
      href: `mailto:${CONTACT_EMAIL}`,
      icon: (
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2}
          d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"
        />
      ),
    },
    {
      label: t('CONTACT_PHONE_LABEL'),
      value: CONTACT_PHONE,
      href: `tel:${CONTACT_PHONE.replace(/\s/g, '')}`,
      icon: (
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2}
          d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z"
        />
      ),
    },
    {
      label: t('CONTACT_HOURS_LABEL'),
      value: t('CONTACT_HOURS_VALUE'),
      icon: (
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2}
          d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
        />
      ),
    },
    {
      label: t('CONTACT_ADDRESS_LABEL'),
      value: t('CONTACT_ADDRESS_VALUE'),
      icon: (
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2}
          d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z"
        />
      ),
    },
  ];

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-cyan-50 to-teal-50">
      <header className="bg-white/98 backdrop-blur-lg border-b border-gray-200/60 shadow-md">
        <div className="container mx-auto px-4 lg:px-8 py-12">
          <h1 className="text-4xl font-bold bg-gradient-to-r from-teal-600 to-cyan-600 bg-clip-text text-transparent font-[var(--font-poppins)] text-center mb-4">
            {t('CONTACT_TITLE')}
          </h1>
          <p className="text-gray-600 text-center max-w-2xl mx-auto">
            {t('CONTACT_SUBTITLE')}
          </p>
        </div>
      </header>

      <div className="container mx-auto px-4 lg:px-8 py-12 max-w-4xl">
        <div className="grid sm:grid-cols-2 gap-6 mb-10">
          {cards.map((card) => (
            <div
              key={card.label}
              className="bg-white rounded-2xl p-6 shadow-lg border border-gray-100 hover:border-teal-200 transition-colors"
            >
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 rounded-xl bg-teal-50 flex items-center justify-center shrink-0">
                  <svg
                    className="w-6 h-6 text-teal-600"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    {card.icon}
                  </svg>
                </div>
                <div>
                  <p className="text-sm font-medium text-gray-500 mb-1">
                    {card.label}
                  </p>
                  {card.href ? (
                    <a
                      href={card.href}
                      className="text-lg font-semibold text-gray-900 hover:text-teal-600 transition-colors break-all"
                    >
                      {card.value}
                    </a>
                  ) : (
                    <p className="text-lg font-semibold text-gray-900">
                      {card.value}
                    </p>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="bg-white rounded-2xl p-8 shadow-lg border border-gray-100 mb-10">
          <h2 className="text-2xl font-bold text-gray-900 mb-4 font-[var(--font-poppins)]">
            {t('CONTACT_DETAILS_TITLE')}
          </h2>
          <p className="text-gray-700 leading-relaxed">{t('CONTACT_DETAILS_BODY')}</p>
        </div>

        <div className="flex flex-wrap justify-center gap-4">
          <Link
            href="/"
            className="px-8 py-3 bg-gradient-to-r from-teal-500 to-cyan-500 text-white rounded-xl font-semibold shadow-lg hover:shadow-xl transition-all"
          >
            {t('CONTACT_BACK_HOME')}
          </Link>
          <Link
            href="/faq"
            className="px-8 py-3 bg-white text-teal-600 border-2 border-teal-500 rounded-xl font-semibold hover:bg-teal-50 transition-all"
          >
            {t('CONTACT_VIEW_FAQ')}
          </Link>
        </div>
      </div>
    </div>
  );
}
