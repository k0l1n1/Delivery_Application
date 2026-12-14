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

      const { data: { session } } = await supabase.auth.getSession();
      if (session?.access_token) {
        const res = await fetch('/api/auth/profile', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'oauth', accessToken: session.access_token }),
        });

        if (res.ok) {
          const json = await res.json();
          if (json.profile) {
            localStorage.setItem('millet_user_role', json.profile.role);
            localStorage.setItem('millet_user_profile', JSON.stringify(json.profile));
          }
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
