'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase/client';

export default function AuthCallbackPage() {
  const router = useRouter();

  useEffect(() => {
    const handleCallback = async () => {
      if (!supabase) {
        router.push('/auth/login');
        return;
      }

      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        const email = user.email;
        const fullName =
          user.user_metadata?.full_name ||
          user.user_metadata?.name ||
          (email ? email.split('@')[0] : 'Customer');

        // Ensure profile exists in public.profiles
        const res = await fetch('/api/auth/profile', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'login', email }),
        });

        let profile;
        if (res.ok) {
          const json = await res.json();
          profile = json.profile;
        } else {
          const signupRes = await fetch('/api/auth/profile', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'signup', email, name: fullName, role: 'customer' }),
          });
          if (signupRes.ok) {
            const json = await signupRes.json();
            profile = json.profile;
          }
        }

        if (profile) {
          localStorage.setItem('millet_user_role', profile.role);
          localStorage.setItem('millet_user_profile', JSON.stringify(profile));
        }
      }

      window.location.href = '/';
    };

    handleCallback();
  }, [router]);

  return (
    <div className="min-h-[60vh] flex items-center justify-center">
      <p className="text-xs font-mono text-noir-500 animate-pulse">
        Verifying your Google account...
      </p>
    </div>
  );
}
