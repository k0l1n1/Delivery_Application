'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase/client';

export default function AuthCallbackPage() {
  const router = useRouter();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    const finishWithAccessToken = async (accessToken: string) => {
      const res = await fetch('/api/auth/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'oauth', accessToken }),
      });

      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.profile) {
        throw new Error(json.error || 'Could not complete Google sign-in.');
      }

      localStorage.setItem('millet_user_role', json.profile.role);
      localStorage.setItem('millet_user_profile', JSON.stringify(json.profile));
      window.location.href = json.profile.role === 'admin' ? '/admin/dashboard' : '/';
    };

    const handleCallback = async () => {
      const client = supabase;
      if (!client) {
        router.replace('/auth/login');
        return;
      }

      try {
        const searchParams = new URLSearchParams(window.location.search);
        const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));

        const oauthError =
          searchParams.get('error_description') ||
          searchParams.get('error') ||
          hashParams.get('error_description') ||
          hashParams.get('error');

        if (oauthError) {
          throw new Error(decodeURIComponent(oauthError.replace(/\+/g, ' ')));
        }

        // Handle PKCE (?code=...) if Supabase returns an authorization code
        const code = searchParams.get('code');
        if (code) {
          const { data, error } = await client.auth.exchangeCodeForSession(code);
          if (error) throw error;
          if (data.session?.access_token) {
            await finishWithAccessToken(data.session.access_token);
            return;
          }
        }

        // Handle hash (#access_token=...) or already-initialized session
        const {
          data: { session },
          error: sessionError,
        } = await client.auth.getSession();
        if (sessionError) throw sessionError;

        if (session?.access_token) {
          await finishWithAccessToken(session.access_token);
          return;
        }

        const hashToken = hashParams.get('access_token');
        if (hashToken) {
          await finishWithAccessToken(hashToken);
          return;
        }

        // Wait briefly for Supabase's async URL hash parsing
        const delayedToken = await new Promise<string | null>((resolve) => {
          const timeout = setTimeout(() => {
            subscription.unsubscribe();
            resolve(null);
          }, 4000);

          const {
            data: { subscription },
          } = client.auth.onAuthStateChange((_event, nextSession) => {
            if (nextSession?.access_token) {
              clearTimeout(timeout);
              subscription.unsubscribe();
              resolve(nextSession.access_token);
            }
          });
        });

        if (!delayedToken) {
          throw new Error('Google sign-in did not return an active session. Please try again.');
        }

        await finishWithAccessToken(delayedToken);
      } catch (err) {
        if (!active) return;
        setErrorMessage(
          err instanceof Error ? err.message : 'Google sign-in failed. Please try again.'
        );
      }
    };

    handleCallback();
    return () => {
      active = false;
    };
  }, [router]);

  if (errorMessage) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center px-4">
        <div className="max-w-md w-full bg-white rounded-3xl border border-[#E8E2D5] p-6 text-center space-y-4 shadow-subtle">
          <h1 className="text-lg font-bold text-[#1A1714]">Google Sign-In Issue</h1>
          <p className="text-xs text-rose-600 font-mono break-words">{errorMessage}</p>
          <Link
            href="/auth/login"
            className="inline-flex items-center justify-center px-6 py-2.5 rounded-full bg-[#F5C443] text-[#1A1714] hover:bg-[#EAB32E] text-xs font-semibold transition-colors"
          >
            Back to Sign In
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[60vh] flex items-center justify-center">
      <p className="text-xs font-mono text-noir-500 animate-pulse">
        Verifying your Google account...
      </p>
    </div>
  );
}
