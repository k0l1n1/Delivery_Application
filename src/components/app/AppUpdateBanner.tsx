'use client';

import React, { useEffect, useState } from 'react';
import { Download, X } from 'lucide-react';

interface VersionManifest {
  versionCode: number;
  versionName: string;
  downloadUrl: string;
  legacyDownloadUrl?: string;
  notes?: string;
}

export default function AppUpdateBanner() {
  const [updateInfo, setUpdateInfo] = useState<{
    versionName: string;
    notes?: string;
    href: string;
  } | null>(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    let active = true;

    const checkForAppUpdate = async () => {
      if (typeof window === 'undefined') return;

      const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } })
        .Capacitor;
      const ua = navigator.userAgent || '';
      const isNativeApp = Boolean(cap?.isNativePlatform?.() || /;\s*wv\b/i.test(ua));
      if (!isNativeApp) return;

      try {
        if (sessionStorage.getItem('millet_dismissed_app_update') === '1') {
          return;
        }
      } catch {
        // ignore
      }

      const match = ua.match(/MilletDelivaryApp\/(\d+)/i);
      const installedVersionCode = match ? parseInt(match[1], 10) : 1;

      try {
        const res = await fetch(`/downloads/version.json?t=${Date.now()}`, {
          cache: 'no-store',
        });
        if (!res.ok || !active) return;

        const manifest = (await res.json()) as VersionManifest;
        if (
          typeof manifest?.versionCode === 'number' &&
          manifest.versionCode > installedVersionCode
        ) {
          const href =
            installedVersionCode < 2 && manifest.legacyDownloadUrl
              ? manifest.legacyDownloadUrl
              : manifest.downloadUrl;

          setUpdateInfo({
            versionName: manifest.versionName || `${manifest.versionCode}.0`,
            notes: manifest.notes,
            href,
          });
        }
      } catch {
        // ignore transient network error
      }
    };

    checkForAppUpdate();
    return () => {
      active = false;
    };
  }, []);

  if (!updateInfo || dismissed) {
    return null;
  }

  const handleDismiss = () => {
    setDismissed(true);
    try {
      sessionStorage.setItem('millet_dismissed_app_update', '1');
    } catch {
      // ignore
    }
  };

  return (
    <div
      role="status"
      aria-live="polite"
      className="bg-[#FFF9E6] border-b border-[#F5C443]/60 text-[#1A1714] px-3 sm:px-6 py-2.5"
    >
      <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-xs sm:text-sm font-bold text-[#1A1714] truncate">
            App Update Available (v{updateInfo.versionName})
          </p>
          {updateInfo.notes && (
            <p className="text-[11px] sm:text-xs text-[#5E5850] truncate">
              {updateInfo.notes}
            </p>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <a
            href={updateInfo.href}
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#F5C443] hover:bg-[#EAB32E] text-[#1A1714] text-xs font-bold transition-colors shadow-2xs"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Update</span>
          </a>
          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Dismiss update notification"
            className="p-1.5 rounded-full text-[#5E5850] hover:text-[#1A1714] hover:bg-[#F2EFE7] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
