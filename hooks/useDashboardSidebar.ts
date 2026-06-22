'use client';

import { useState, useEffect, useCallback } from 'react';

const MOBILE_MAX = 1023;

/** Shared sidebar behavior for seller / workshop / admin dashboards. */
export function useDashboardSidebar() {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia(`(max-width: ${MOBILE_MAX}px)`);
    const sync = () => {
      const mobile = mq.matches;
      setIsMobile(mobile);
      setSidebarOpen(!mobile);
    };
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  const toggleSidebar = useCallback(() => {
    setSidebarOpen((open) => !open);
  }, []);

  const closeSidebarIfMobile = useCallback(() => {
    setSidebarOpen((open) => {
      if (typeof window !== 'undefined' && window.matchMedia(`(max-width: ${MOBILE_MAX}px)`).matches) {
        return false;
      }
      return open;
    });
  }, []);

  return {
    sidebarOpen,
    setSidebarOpen,
    isMobile,
    toggleSidebar,
    closeSidebarIfMobile,
  };
}

export function getDashboardAsideClass(
  isRTL: boolean,
  isMobile: boolean,
  sidebarOpen: boolean,
): string {
  const side = isRTL ? 'right-0' : 'left-0';
  const hiddenOffScreen = isMobile && !sidebarOpen
    ? isRTL
      ? 'translate-x-full'
      : '-translate-x-full'
    : 'translate-x-0';
  const width = isMobile ? 'w-[min(100vw-3rem,16rem)] sm:w-64' : sidebarOpen ? 'w-64' : 'w-20';

  return [
    'fixed top-0 h-screen text-white transition-all duration-300 flex flex-col overflow-hidden z-50',
    side,
    width,
    hiddenOffScreen,
  ].join(' ');
}

export function getDashboardMainClass(isRTL: boolean, isMobile: boolean, sidebarOpen: boolean): string {
  if (isMobile) {
    return 'flex-1 flex flex-col overflow-hidden relative w-full min-w-0';
  }
  const offset = sidebarOpen
    ? isRTL
      ? 'lg:mr-64'
      : 'lg:ml-64'
    : isRTL
      ? 'lg:mr-20'
      : 'lg:ml-20';
  return `flex-1 flex flex-col overflow-hidden relative transition-[margin] duration-300 min-w-0 ${offset}`;
}

export const dashboardDropdownClass = (isRTL: boolean) =>
  `absolute ${isRTL ? 'left-0' : 'right-0'} mt-2 w-[min(calc(100vw-1.5rem),24rem)] sm:w-96 max-w-[calc(100vw-1.5rem)] bg-white rounded-xl shadow-lg border border-gray-200 z-50 max-h-[min(70vh,600px)] flex flex-col`;

export const dashboardPageClass =
  'p-3 sm:p-4 md:p-6 bg-gradient-to-br from-gray-50 via-teal-50/30 to-gray-100 max-w-full overflow-x-hidden min-w-0';

export const dashboardPageClassWorkshop =
  'p-3 sm:p-4 md:p-6 bg-gradient-to-br from-gray-50 via-blue-50/30 to-gray-100 max-w-full overflow-x-hidden min-w-0';

export const dashboardPageClassAdmin =
  'p-3 sm:p-4 md:p-6 bg-gradient-to-br from-gray-50 via-purple-50/30 to-gray-100 max-w-full overflow-x-hidden min-w-0';

export const dashboardPageClassSponsor =
  'p-3 sm:p-4 md:p-6 bg-gradient-to-br from-gray-50 via-amber-50/20 to-gray-100 max-w-full overflow-x-hidden min-w-0';

export const dashboardStatCardClass =
  'rounded-xl sm:rounded-2xl shadow-lg p-4 sm:p-6 border hover:shadow-xl transition-all duration-300 sm:hover:-translate-y-1';

export const dashboardTitleClass =
  'text-xl sm:text-2xl md:text-3xl font-bold text-gray-900 font-[var(--font-poppins)] mb-1 sm:mb-2';

export const dashboardSubtitleClass = 'text-sm sm:text-base text-gray-600';

export const dashboardCardClass =
  'bg-white rounded-xl sm:rounded-2xl shadow-lg p-4 sm:p-6 border border-gray-200';

export const dashboardStatValueClass =
  'text-2xl sm:text-3xl md:text-4xl font-bold font-[var(--font-poppins)]';

export const dashboardStatValueClassMd =
  'text-2xl sm:text-3xl font-bold font-[var(--font-poppins)]';

export const dashboardHeaderClass =
  'bg-white border-b border-gray-200 shadow-sm px-3 sm:px-4 md:px-6 py-3 sm:py-4 flex items-center justify-between gap-2 min-w-0';

export const dashboardUserMenuClass = (isRTL: boolean) =>
  `absolute ${isRTL ? 'left-0' : 'right-0'} mt-2 w-[min(calc(100vw-1.5rem),14rem)] sm:w-56 bg-white rounded-xl shadow-lg border border-gray-200 z-50`;

export const dashboardFilterScrollClass =
  'flex gap-2 sm:gap-3 overflow-x-auto pb-1 -mx-1 px-1 scrollbar-thin scrollbar-thumb-gray-300';
