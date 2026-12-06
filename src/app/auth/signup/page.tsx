'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/store/auth-context';
import { validateAuthContact } from '@/lib/utils';
import { supabase } from '@/lib/supabase/client';
import { ArrowRight } from 'lucide-react';

export default function SignupPage() {
  const router = useRouter();
  const { signup } = useAuth();
  const [name, setName] = useState('');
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

    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('Please enter your full name.');
      return;
    }

    const result = validateAuthContact(identifier);
    if (!result.valid) {
      setError(result.error);
      return;
    }

    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setLoading(true);
    try {
      await signup({ name: trimmedName, ...result.credentials, password }, 'customer');
      router.push(redirectPath);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create account.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-20 space-y-8">
      <div className="text-center space-y-2">
        <span className="font-mono text-3xl font-black tracking-widest text-black dark:text-white">MILLET CAFE</span>
        <h1 className="text-2xl font-bold tracking-tight text-black dark:text-white">Create Account</h1>
        <p className="text-xs text-noir-500 dark:text-noir-400 font-mono">
          Register with your email address or mobile number
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-3.5 bg-white dark:bg-[#121212] p-6 rounded-3xl border border-noir-200 dark:border-noir-800 shadow-subtle">
        <input
          type="text"
          required
          aria-label="Full name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Full name"
          className="w-full px-4 py-3.5 rounded-2xl border border-noir-300 dark:border-noir-700 bg-transparent text-sm text-black dark:text-white placeholder:text-noir-400 dark:placeholder:text-noir-500 focus:outline-none focus:border-black dark:focus:border-white transition-colors"
        />

        <input
          type="text"
          required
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
          aria-label="Password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Password"
          className="w-full px-4 py-3.5 rounded-2xl border border-noir-300 dark:border-noir-700 bg-transparent text-sm text-black dark:text-white placeholder:text-noir-400 dark:placeholder:text-noir-500 focus:outline-none focus:border-black dark:focus:border-white transition-colors"
        />

        {error && (
          <p className="text-xs text-red-600 dark:text-red-400 font-mono px-1">{error}</p>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full py-3.5 rounded-full bg-black text-white dark:bg-white dark:text-black hover:bg-noir-800 dark:hover:bg-noir-200 text-xs font-semibold tracking-wide transition-colors flex items-center justify-center gap-2 mt-1"
        >
          <span>{loading ? 'Creating Membership...' : 'Create Account'}</span>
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
          Already have an account?{' '}
          <Link
            href={redirectPath !== '/' ? `/auth/login?redirect=${encodeURIComponent(redirectPath)}` : '/auth/login'}
            className="text-black dark:text-white font-semibold underline"
          >
            Sign In
          </Link>
        </p>
      </form>
    </div>
  );
}
