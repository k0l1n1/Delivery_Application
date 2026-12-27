'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/store/auth-context';
import { validateAuthContact } from '@/lib/utils';
import { supabase } from '@/lib/supabase/client';
import { ArrowRight } from 'lucide-react';

export default function LoginPage() {
  const router = useRouter();
  const { login } = useAuth();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [redirectPath, setRedirectPath] = useState('/');

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const redir = params.get('redirect');
      if (redir && redir.startsWith('/')) {
        setRedirectPath(redir);
      }
    }
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const routeForRole = (userRole: string) => {
      if (userRole === 'admin') {
        return redirectPath !== '/' ? redirectPath : '/admin/dashboard';
      }
      if (userRole === 'restaurant_owner') {
        return redirectPath !== '/' && !redirectPath.startsWith('/admin')
          ? redirectPath
          : '/restaurant/dashboard';
      }
      if (userRole === 'delivery_partner') {
        return redirectPath !== '/' && !redirectPath.startsWith('/admin')
          ? redirectPath
          : '/delivery/dashboard';
      }
      const isStaffRoute =
        redirectPath.startsWith('/admin') ||
        redirectPath.startsWith('/restaurant/') ||
        redirectPath.startsWith('/delivery/');
      return isStaffRoute ? '/' : redirectPath;
    };

    const trimmed = identifier.trim();
    const looksLikeUsername =
      Boolean(trimmed) && !trimmed.includes('@') && !/^[\d+\s()-]+$/.test(trimmed);

    if (looksLikeUsername) {
      setLoading(true);
      try {
        const loggedInProfile = await login({ username: trimmed, password });
        router.push(routeForRole(loggedInProfile.role));
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Invalid username or password.');
      } finally {
        setLoading(false);
      }
      return;
    }

    const result = validateAuthContact(identifier);
    if (!result.valid) {
      setError(result.error);
      return;
    }

    setLoading(true);
    try {
      const loggedInProfile = await login({ ...result.credentials, password }, 'customer');
      router.replace(routeForRole(loggedInProfile.role));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No account found. Please create an account first.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-10 sm:py-20 space-y-6 sm:space-y-8">
      <div className="text-center space-y-2">
        <span className="font-mono text-2xl sm:text-3xl font-black tracking-widest text-black dark:text-white">MILLET CAFE</span>
        <h1 className="text-2xl font-bold tracking-tight text-black dark:text-white">Sign In</h1>
        <p className="text-xs text-noir-500 dark:text-noir-400 font-mono">
          Use your email address or mobile number to sign in
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-3.5 bg-white p-5 sm:p-6 rounded-3xl border border-[#E8E2D5] shadow-subtle">
        <input
          type="text"
          required
          autoComplete="username"
          aria-label="Email address or mobile number"
          value={identifier}
          onChange={(e) => {
            setIdentifier(e.target.value);
            if (error) setError('');
          }}
          placeholder="Email address or mobile number"
          className="w-full px-4 py-3.5 rounded-2xl border border-noir-300 dark:border-noir-700 bg-transparent text-sm text-black dark:text-white placeholder:text-noir-400 dark:placeholder:text-noir-500 focus:outline-none focus:border-black dark:focus:border-white transition-colors"
        />

        <input
          type="password"
          required
          autoComplete="current-password"
          aria-label="Password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Password"
          className="w-full px-4 py-3.5 rounded-2xl border border-noir-300 dark:border-noir-700 bg-transparent text-sm text-black dark:text-white placeholder:text-noir-400 dark:placeholder:text-noir-500 focus:outline-none focus:border-black dark:focus:border-white transition-colors"
        />

        {error && (
          <p role="alert" className="text-xs text-red-600 dark:text-red-400 font-mono px-1">{error}</p>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full py-3.5 rounded-full bg-[#F5C443] text-[#1A1714] hover:bg-[#EAB32E] text-xs font-semibold tracking-wide transition-colors flex items-center justify-center gap-2 mt-1"
        >
          <span>{loading ? 'Authenticating...' : 'Sign In'}</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={async () => {
            if (!supabase) {
              setError('Supabase is not configured.');
              return;
            }
            const { error: oauthErr } = await supabase.auth.signInWithOAuth({
              provider: 'google',
              options: { redirectTo: `${window.location.origin}/auth/callback` },
            });
            if (oauthErr) setError(oauthErr.message);
          }}
          className="w-full py-3 rounded-full border border-noir-300 dark:border-noir-700 text-xs font-semibold text-black dark:text-white hover:bg-noir-100 dark:hover:bg-noir-800 transition-colors flex items-center justify-center gap-2"
        >
          <span>Continue with Google</span>
        </button>

        <p className="text-center text-xs text-noir-500 dark:text-noir-400 pt-2">
          New student?{' '}
          <Link
            href={redirectPath !== '/' ? `/auth/signup?redirect=${encodeURIComponent(redirectPath)}` : '/auth/signup'}
            className="text-black dark:text-white font-semibold underline"
          >
            Register Account
          </Link>
        </p>
      </form>
    </div>
  );
}
