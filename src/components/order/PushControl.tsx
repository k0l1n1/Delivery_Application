'use client';

import { Capacitor } from '@capacitor/core';
import { useEffect, useState } from 'react';
import { useAuth } from '@/lib/store/auth-context';

const key = 'millet_push_device';
const config = process.env.NEXT_PUBLIC_FIREBASE_CONFIG;
const vapidKey = process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY;
const android = () => Capacitor.getPlatform() === 'android';

async function registerToken() {
  if (android()) {
    const { PushNotifications: push } = await import('@capacitor/push-notifications');
    const permission = await push.requestPermissions();
    if (permission.receive !== 'granted')
      throw new Error('Allow notifications in Android settings.');
    const handlers: Array<{ remove: () => Promise<void> }> = [];
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      let resolve!: (s: string) => void, reject!: (err: Error) => void;
      const promise = new Promise<string>((yes, no) => {
        resolve = yes;
        reject = no;
      });
      const result = { resolve, reject, promise };
      handlers.push(await push.addListener('registration', (token) => result.resolve(token.value)));
      handlers.push(
        await push.addListener('registrationError', () =>
          result.reject(new Error('Android registration failed.')),
        ),
      );
      timer = setTimeout(() => result.reject(new Error('Registration timed out.')), 20000);
      void push.register().catch(result.reject);
      return await result.promise;
    } finally {
      clearTimeout(timer);
      await Promise.all(handlers.map((h) => h.remove()));
    }
  }
  if (!config || !vapidKey || !('Notification' in window) || !('serviceWorker' in navigator))
    throw new Error('Push is unavailable in this browser.');
  if ((await Notification.requestPermission()) !== 'granted')
    throw new Error('Allow notifications in browser settings.');
  const { initializeApp, getApps } = await import('@firebase/app');
  const { getMessaging, getToken, isSupported } = await import('@firebase/messaging');
  if (!(await isSupported())) throw new Error('Browser notifications unsupported.');
  const app =
    getApps().find((a) => a.name === 'millet') ?? initializeApp(JSON.parse(config), 'millet');
  const serviceWorkerRegistration = await navigator.serviceWorker.register(
    '/firebase-messaging-sw.js',
  );
  await navigator.serviceWorker.ready;
  return getToken(getMessaging(app), { vapidKey, serviceWorkerRegistration });
}

async function save(token: string, remove = false) {
  const response = await fetch('/api/push', {
    method: remove ? 'DELETE' : 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token, platform: android() ? 'android' : 'web' }),
  });
  if (!response.ok) throw new Error('Could not save notification preference.');
}

export function PushControl() {
  const { user } = useAuth();
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!user?.id || process.env.NEXT_PUBLIC_PUSH_ENABLED !== 'true') return;
    const saved = localStorage.getItem(key);
    setEnabled(!!saved);
    if (!saved) return;
    let active = true;
    async function renew() {
      try {
        const token = await registerToken();
        if (!active || localStorage.getItem(key) !== saved) return;
        await save(token);
        localStorage.setItem(key, token);
        if (saved && token !== saved) await save(saved, true);
      } catch {
        if (active) setError('Check your notification settings and retry.');
      }
    }
    void renew();
    return () => {
      active = false;
    };
  }, [user?.id]);
  if (!user || user.id === 'admin-root' || process.env.NEXT_PUBLIC_PUSH_ENABLED !== 'true')
    return null;
  async function toggle() {
    setBusy(true);
    setError('');
    try {
      if (enabled) {
        const saved = localStorage.getItem(key);
        if (saved) await save(saved, true);
        localStorage.removeItem(key);
      } else {
        const token = await registerToken();
        await save(token);
        localStorage.setItem(key, token);
      }
      setEnabled(!enabled);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Notification registration failed.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="text-center text-sm px-4 py-3">
      <button
        className="rounded-full border px-4 py-2"
        aria-pressed={enabled}
        disabled={busy}
        onClick={toggle}
      >
        {busy ? 'Saving…' : enabled ? 'Disable device alerts' : 'Enable device alerts'}
      </button>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
