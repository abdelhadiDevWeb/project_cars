'use client';

import { usePathname } from 'next/navigation';
import LanguageSwitcher from './LanguageSwitcher';

export default function GlobalLanguageSwitcher() {
  const pathname = usePathname();

  if (pathname?.startsWith('/dashboard-admin')) {
    return null;
  }

  return (
    <div className="fixed bottom-4 right-4 sm:bottom-4 sm:left-4 sm:right-auto z-[9998]">
      <LanguageSwitcher />
    </div>
  );
}
