'use client';

import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';

/**
 * Safely read JSON state from sessionStorage with a fallback.
 */
export function readSessionState<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

/**
 * Safely write JSON state to sessionStorage.
 */
export function writeSessionState<T>(key: string, value: T): void {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors
  }
}

/**
 * Save and smoothly restore window scroll position for the current route across browser refreshes.
 */
export function usePreserveScroll(ready = true) {
  const pathname = usePathname();
  const restoredForPathRef = useRef<string | null>(null);
  const storageKey = `millet_scroll_${pathname || '/'}`;

  useEffect(() => {
    if (typeof window === 'undefined') return;

    let saveTimer: ReturnType<typeof setTimeout> | null = null;
    const saveScroll = () => {
      try {
        sessionStorage.setItem(storageKey, String(window.scrollY));
      } catch {
        // ignore
      }
    };

    const handleScroll = () => {
      if (saveTimer) clearTimeout(saveTimer);
      saveTimer = setTimeout(saveScroll, 120);
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('pagehide', saveScroll);
    window.addEventListener('beforeunload', saveScroll);

    return () => {
      if (saveTimer) clearTimeout(saveTimer);
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('pagehide', saveScroll);
      window.removeEventListener('beforeunload', saveScroll);
    };
  }, [storageKey]);

  useEffect(() => {
    if (!ready || typeof window === 'undefined') return;
    if (restoredForPathRef.current === storageKey) return;
    restoredForPathRef.current = storageKey;

    // Respect explicit hash anchors such as #location or #about
    if (window.location.hash) return;

    try {
      const saved = sessionStorage.getItem(storageKey);
      const y = saved ? Number(saved) : 0;
      if (Number.isFinite(y) && y > 0) {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            window.scrollTo({ top: y, behavior: 'auto' });
          });
        });
      }
    } catch {
      // ignore
    }
  }, [ready, storageKey]);
}
