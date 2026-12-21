'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useMenu } from '@/lib/store/menu-store';

export default function Footer() {
  const { siteSettings } = useMenu();
  const [isNativeApp, setIsNativeApp] = useState(false);

  useEffect(() => {
    const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } })
      .Capacitor;
    const isAndroidWebView = /;\s*wv\b/i.test(navigator.userAgent || '');
    if (cap?.isNativePlatform?.() || isAndroidWebView) {
      setIsNativeApp(true);
    }
  }, []);
  return (
    <footer
      id="about"
      className="bg-[#F2EFE7] text-[#1A1714] border-t border-[#E8E2D5] mt-12 sm:mt-20 transition-colors"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-16">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-8 sm:gap-10">
          {/* Brand Info */}
          <div className="sm:col-span-2 space-y-3 sm:space-y-4">
            <div className="flex items-center gap-2 min-w-0">
              <span className="font-mono text-2xl sm:text-3xl font-black tracking-wider sm:tracking-widest text-black dark:text-white break-words">{siteSettings.brandName}</span>
            </div>
            <p className="text-noir-600 dark:text-noir-400 text-sm max-w-sm leading-relaxed">
              {siteSettings.footerTagline}
            </p>
            <div className="pt-2 text-xs text-noir-500 dark:text-noir-400 font-mono space-y-1">
              <p>{siteSettings.operatingHours}</p>
              <p className="text-[11px] text-noir-400 dark:text-noir-500">100% Natural • Zero Preservatives • Wholesome Grains</p>
            </div>
          </div>

          {/* Column 1: Food Menu (Updated to the 6 exact active categories) */}
          <div className="space-y-3">
            <p className="text-xs font-mono uppercase tracking-widest text-noir-500 dark:text-noir-400 font-semibold">Food Menu</p>
            <ul className="space-y-2 text-sm text-noir-600 dark:text-noir-300 font-medium">
              <li>
                <Link href="/" className="hover:text-black dark:hover:text-white transition-colors">
                  All Items
                </Link>
              </li>
              <li>
                <Link href="/?category=combo" className="hover:text-black dark:hover:text-white transition-colors">
                  Combo Meals
                </Link>
              </li>
              <li>
                <Link href="/?category=non-veg" className="hover:text-black dark:hover:text-white transition-colors">
                  Non Veg
                </Link>
              </li>
              <li>
                <Link href="/?category=veg" className="hover:text-black dark:hover:text-white transition-colors">
                  Veg
                </Link>
              </li>
              <li>
                <Link href="/?category=drinks" className="hover:text-black dark:hover:text-white transition-colors">
                  Drinks
                </Link>
              </li>
              <li>
                <Link href="/?category=snacks" className="hover:text-black dark:hover:text-white transition-colors">
                  Snacks
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 2: Customer Access (Updated from internal dashboards to customer links) */}
          <div className="space-y-3">
            <p className="text-xs font-mono uppercase tracking-widest text-noir-500 dark:text-noir-400 font-semibold">Customer Access</p>
            <ul className="space-y-2 text-sm text-noir-600 dark:text-noir-300 font-medium">
              <li>
                <Link href="/profile" className="hover:text-black dark:hover:text-white transition-colors">
                  My Account & Orders
                </Link>
              </li>
              <li>
                <Link href="/cart" className="hover:text-black dark:hover:text-white transition-colors">
                  Food Bag
                </Link>
              </li>
              <li>
                <Link href="/checkout" className="hover:text-black dark:hover:text-white transition-colors">
                  Checkout
                </Link>
              </li>
              {!isNativeApp && (
                <li>
                  <a
                    href="/downloads/noir-delivery.apk"
                    download="noir-delivery.apk"
                    className="hover:text-black dark:hover:text-white transition-colors inline-flex items-center gap-1.5"
                  >
                    Download Android App
                  </a>
                </li>
              )}
            </ul>
          </div>

          {/* Column 3: Delivery Zones & Campus Info */}
          <div id="location" className="space-y-3 scroll-mt-24">
            <p className="text-xs font-mono uppercase tracking-widest text-noir-500 dark:text-noir-400 font-semibold">Delivery Zones</p>
            <ul className="space-y-2 text-sm text-noir-600 dark:text-noir-400">
              {siteSettings.deliveryLocations.slice(0, 5).map((loc) => (
                <li key={loc}>{loc}</li>
              ))}
            </ul>
          </div>
        </div>

        {/* Bottom bar */}
        <div className="mt-10 sm:mt-16 pt-6 sm:pt-8 border-t border-[#E8E2D5] flex flex-col sm:flex-row items-center justify-between gap-2 text-center sm:text-left text-xs text-noir-500">
          <p>© {new Date().getFullYear()} {siteSettings.brandName}. All rights reserved.</p>
          <p className="font-mono">Fresh Campus Delivery Platform</p>
        </div>
      </div>
    </footer>
  );
}
