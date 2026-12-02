'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/store/auth-context';
import { detectContactType, validateAuthContact } from '@/lib/utils';
import { Lock, Mail, Phone, User, ArrowRight } from 'lucide-react';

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

  const detectedType = detectContactType(identifier);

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

    setLoading(true);
    await signup({ name: trimmedName, ...result.credentials }, 'customer');
    setLoading(false);
    router.push(redirectPath);
  };

  return (
    <div className="max-w-md mx-auto px-4 py-20 space-y-8">
      <div className="text-center space-y-2">
        <span className="font-mono text-3xl font-black tracking-widest text-black dark:text-white">MILLET CAFE</span>
        <h1 className="text-2xl font-bold tracking-tight text-black dark:text-white">Create Account</h1>
        <p className="text-xs text-noir-500 dark:text-noir-400 font-mono">
          Register with your email address or phone number
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4 bg-white dark:bg-[#121212] p-6 rounded-3xl border border-noir-200 dark:border-noir-800 shadow-subtle">
        <div>
          <label className="text-xs font-mono uppercase text-noir-500 dark:text-noir-400">Full Name</label>
          <div className="relative mt-1">
            <User className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-noir-400" />
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. John Doe"
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-noir-300 dark:border-noir-800 text-xs focus:outline-none focus:border-black dark:focus:border-white"
            />
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between">
            <label className="text-xs font-mono uppercase text-noir-500 dark:text-noir-400">
              Email or Phone Number
            </label>
            {detectedType && (
              <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded-full bg-noir-100 dark:bg-noir-800 text-noir-600 dark:text-noir-300">
                {detectedType}
              </span>
            )}
          </div>
          <div className="relative mt-1">
            {detectedType === 'phone' ? (
              <Phone className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-noir-400" />
            ) : (
              <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-noir-400" />
            )}
            <input
              type="text"
              required
              value={identifier}
              onChange={(e) => {
                setIdentifier(e.target.value);
                if (error) setError('');
              }}
              placeholder="e.g. user@campus.edu or +91 98765 43210"
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-noir-300 dark:border-noir-800 text-xs focus:outline-none focus:border-black dark:focus:border-white"
            />
          </div>
        </div>

        <div>
          <label className="text-xs font-mono uppercase text-noir-500 dark:text-noir-400">Password</label>
          <div className="relative mt-1">
            <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-noir-400" />
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••••••"
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-noir-300 dark:border-noir-800 text-xs focus:outline-none focus:border-black dark:focus:border-white"
            />
          </div>
        </div>

        {error && (
          <p className="text-xs text-red-600 dark:text-red-400 font-mono">{error}</p>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full py-3.5 rounded-full bg-black text-white dark:bg-white dark:text-black hover:bg-noir-800 dark:hover:bg-noir-200 text-xs font-semibold tracking-wide transition-colors flex items-center justify-center gap-2"
        >
          <span>{loading ? 'Creating Membership...' : 'Create Account'}</span>
          <ArrowRight className="w-3.5 h-3.5" />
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
