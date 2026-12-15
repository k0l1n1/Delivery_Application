'use client';

import React, { useEffect } from 'react';

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('App error boundary caught:', error);
  }, [error]);

  const handleResetCacheAndReload = () => {
    try {
      const keysToClear = [
        'noir_cart',
        'millet_user_profile',
        'millet_user_role',
        'millet_orders',
        'millet_menu_restaurants',
        'millet_menu_coupons',
        'millet_site_settings',
      ];
      keysToClear.forEach((k) => localStorage.removeItem(k));
    } catch {
      // ignore storage errors
    }
    if (typeof window !== 'undefined') {
      window.location.href = '/';
    } else {
      reset();
    }
  };

  return (
    <div className="min-h-[60vh] flex items-center justify-center px-4 py-12">
      <div className="max-w-md w-full bg-white rounded-3xl border border-[#E8E2D5] p-6 sm:p-8 text-center space-y-4 shadow-subtle">
        <h1 className="text-lg sm:text-xl font-bold text-[#1A1714]">
          Something didn&apos;t load properly
        </h1>
        <p className="text-xs sm:text-sm text-[#5E5850] leading-relaxed">
          {error?.message || 'A temporary browser error occurred while loading the page.'}
        </p>
        <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
          <button
            type="button"
            onClick={() => reset()}
            className="flex-1 py-2.5 px-4 rounded-full bg-[#F5C443] text-[#1A1714] hover:bg-[#EAB32E] text-xs font-semibold transition-colors"
          >
            Try Again
          </button>
          <button
            type="button"
            onClick={handleResetCacheAndReload}
            className="flex-1 py-2.5 px-4 rounded-full border border-[#E8E2D5] bg-white hover:bg-[#FAF8F3] text-xs font-semibold text-[#1A1714] transition-colors"
          >
            Reset Cache &amp; Reload
          </button>
        </div>
      </div>
    </div>
  );
}
