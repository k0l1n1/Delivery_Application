'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/store/auth-context';
import { Lock, Mail, Phone, User, ArrowRight } from 'lucide-react';

type AuthMethod = 'email' | 'phone';

export default function SignupPage() {
  const router = useRouter();
  const { signup } = useAuth();
  const [authMethod, setAuthMethod] = useState<AuthMethod>('email');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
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

  const handleMethodChange = (method: AuthMethod) => {
    setAuthMethod(method);
    setError('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('Please enter your full name.');
      return;
    }

    if (authMethod === 'email') {
      const trimmedEmail = email.trim();
      if (!trimmedEmail || !trimmedEmail.includes('@')) {
        setError('Please enter a valid email address.');
        return;
      }
      setLoading(true);
      await signup({ name: trimmedName, email: trimmedEmail }, 'customer');
    } else {
      const digitsOnly = phone.replace(/\D/g, '');
      if (digitsOnly.length < 10) {
        setError('Please enter a valid phone number (at least 10 digits).');
        return;
      }
      setLoading(true);
      await signup({ name: trimmedName, phone: phone.trim() }, 'customer');
    }

    setLoading(false);
    router.push(redirectPath);
  };

  return (
    <div className="max-w-md mx-auto px-4 py-20 space-y-8">
      <div className="text-center space-y-2">
        <span className="font-mono text-3xl font-black tracking-widest text-black dark:text-white">MILLET CAFE</span>
        <h1 className="text-2xl font-bold tracking-tight text-black dark:text-white">Create Account</h1>
        <p className="text-xs text-noir-500 dark:text-noir-400 font-mono">
          Register using your email address or phone number
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4 bg-white dark:bg-[#121212] p-6 rounded-3xl border border-noir-200 dark:border-noir-800 shadow-subtle">
        {/* Auth Method Toggle */}
        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-noir-100 dark:bg-[#1a1a1a] border border-noir-200/80 dark:border-noir-800">
          <button
            type="button"
            onClick={() => handleMethodChange('email')}
            className={`py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
              authMethod === 'email'
                ? 'bg-black text-white dark:bg-white dark:text-black shadow-2xs'
                : 'text-noir-600 dark:text-noir-400 hover:text-black dark:hover:text-white'
            }`}
          >
            <Mail className="w-3.5 h-3.5" />
            <span>Email</span>
          </button>
          <button
            type="button"
            onClick={() => handleMethodChange('phone')}
            className={`py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
              authMethod === 'phone'
                ? 'bg-black text-white dark:bg-white dark:text-black shadow-2xs'
                : 'text-noir-600 dark:text-noir-400 hover:text-black dark:hover:text-white'
            }`}
          >
            <Phone className="w-3.5 h-3.5" />
            <span>Phone Number</span>
          </button>
        </div>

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

        {authMethod === 'email' ? (
          <div>
            <label className="text-xs font-mono uppercase text-noir-500 dark:text-noir-400">Email Address</label>
            <div className="relative mt-1">
              <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-noir-400" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="e.g. user@campus.edu"
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-noir-300 dark:border-noir-800 text-xs focus:outline-none focus:border-black dark:focus:border-white"
              />
            </div>
          </div>
        ) : (
          <div>
            <label className="text-xs font-mono uppercase text-noir-500 dark:text-noir-400">Phone Number</label>
            <div className="relative mt-1">
              <Phone className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-noir-400" />
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="e.g. +91 98765 43210"
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-noir-300 dark:border-noir-800 text-xs focus:outline-none focus:border-black dark:focus:border-white"
              />
            </div>
          </div>
        )}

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
