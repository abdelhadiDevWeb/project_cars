'use client';

import Link from 'next/link';
import { useT } from '../../utils/i18n';

export default function AidePage() {
  const t = useT();

  const sections = [
    {
      title: t('AIDE_WHAT_TITLE'),
      body: t('AIDE_WHAT_BODY'),
      icon: (
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2}
          d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
        />
      ),
    },
    {
      title: t('AIDE_BUYERS_TITLE'),
      body: t('AIDE_BUYERS_BODY'),
      icon: (
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2}
          d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z"
        />
      ),
    },
    {
      title: t('AIDE_SELLERS_TITLE'),
      body: t('AIDE_SELLERS_BODY'),
      icon: (
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2}
          d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
        />
      ),
    },
    {
      title: t('AIDE_WORKSHOPS_TITLE'),
      body: t('AIDE_WORKSHOPS_BODY'),
      icon: (
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2}
          d="M19.428 15.428a2 2 0 00-1.022-.547l-2.387-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5a2 2 0 010 2.828l-5 5a2 2 0 01-2.828 0l-5-5A2 2 0 007 14.172V5L8 4z"
        />
      ),
    },
  ];

  const steps = [
    t('AIDE_STEP_1'),
    t('AIDE_STEP_2'),
    t('AIDE_STEP_3'),
    t('AIDE_STEP_4'),
  ];

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-cyan-50 to-teal-50">
      <header className="bg-white/98 backdrop-blur-lg border-b border-gray-200/60 shadow-md">
        <div className="container mx-auto px-4 lg:px-8 py-12">
          <h1 className="text-4xl font-bold bg-gradient-to-r from-teal-600 to-cyan-600 bg-clip-text text-transparent font-[var(--font-poppins)] text-center mb-4">
            {t('AIDE_TITLE')}
          </h1>
          <p className="text-gray-600 text-center max-w-3xl mx-auto text-lg">
            {t('AIDE_SUBTITLE')}
          </p>
        </div>
      </header>

      <div className="container mx-auto px-4 lg:px-8 py-12 max-w-5xl">
        <div className="grid md:grid-cols-2 gap-6 mb-12">
          {sections.map((section) => (
            <div
              key={section.title}
              className="bg-white rounded-2xl p-6 shadow-lg border border-gray-100 hover:border-teal-200 transition-all"
            >
              <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-teal-500 to-cyan-500 flex items-center justify-center mb-4">
                <svg
                  className="w-6 h-6 text-white"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  {section.icon}
                </svg>
              </div>
              <h2 className="text-xl font-bold text-gray-900 mb-3 font-[var(--font-poppins)]">
                {section.title}
              </h2>
              <p className="text-gray-700 leading-relaxed">{section.body}</p>
            </div>
          ))}
        </div>

        <div className="bg-white rounded-2xl p-8 shadow-lg border border-gray-100 mb-10">
          <h2 className="text-2xl font-bold text-gray-900 mb-6 font-[var(--font-poppins)] text-center">
            {t('AIDE_STEPS_TITLE')}
          </h2>
          <ol className="space-y-4 max-w-2xl mx-auto">
            {steps.map((step, index) => (
              <li key={step} className="flex items-start gap-4">
                <span className="flex-shrink-0 w-8 h-8 rounded-full bg-teal-500 text-white font-bold flex items-center justify-center text-sm">
                  {index + 1}
                </span>
                <span className="text-gray-800 pt-1">{step}</span>
              </li>
            ))}
          </ol>
        </div>

        <div className="flex flex-wrap justify-center gap-4">
          <Link
            href="/register"
            className="px-8 py-3 bg-gradient-to-r from-teal-500 to-cyan-500 text-white rounded-xl font-semibold shadow-lg hover:shadow-xl transition-all"
          >
            {t('AIDE_CTA_REGISTER')}
          </Link>
          <Link
            href="/contact"
            className="px-8 py-3 bg-white text-teal-600 border-2 border-teal-500 rounded-xl font-semibold hover:bg-teal-50 transition-all"
          >
            {t('AIDE_CTA_CONTACT')}
          </Link>
          <Link
            href="/"
            className="px-8 py-3 text-gray-700 border border-gray-300 rounded-xl font-semibold hover:bg-gray-50 transition-all"
          >
            {t('CONTACT_BACK_HOME')}
          </Link>
        </div>
      </div>
    </div>
  );
}
