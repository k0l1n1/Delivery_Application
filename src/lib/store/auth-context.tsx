'use client';

import React, { createContext, useContext, useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { LogOut } from 'lucide-react';
import { Profile, UserRole, Address } from '@/types/database';
import { supabase, isSupabaseConfigured } from '@/lib/supabase/client';

interface AuthContextType {
  user: Profile | null;
  role: UserRole;
  addresses: Address[];
  isLoading: boolean;
  login: (
    credentials: { email?: string; phone?: string; username?: string; password?: string },
    role?: UserRole,
    name?: string
  ) => Promise<Profile>;
  signup: (credentials: { email?: string; phone?: string; password?: string; name: string }, role?: UserRole) => Promise<void>;
  logout: () => void;
  deleteAccount: () => Promise<void>;
  switchRole: (newRole: UserRole) => void;
  addAddress: (address: Omit<Address, 'id' | 'user_id'>) => void;
  setSingleAddress: (address: Omit<Address, 'id' | 'user_id'>) => void;
  setDefaultAddress: (id: string) => void;
  deleteAddress: (id: string) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [role, setRole] = useState<UserRole>('customer');
  const [user, setUser] = useState<Profile | null>(null);
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [showSignOutConfirm, setShowSignOutConfirm] = useState<boolean>(false);
  const [authTransition, setAuthTransition] = useState<{
    type: 'signin' | 'signout';
    name?: string;
  } | null>(null);

  const triggerSignInAnimation = (name?: string) => {
    setAuthTransition({ type: 'signin', name });
    setTimeout(() => {
      setAuthTransition(null);
    }, 900);
  };

  const getAddressKey = (uid?: string) =>
    uid ? `millet_user_addresses_${uid}` : 'millet_user_addresses_guest';

  useEffect(() => {
    let active = true;
    const initAuth = async () => {
      try {
        const savedRole = localStorage.getItem('millet_user_role') as UserRole;
        const savedUser = localStorage.getItem('millet_user_profile');

        if (savedUser) {
          const parsedUser = JSON.parse(savedUser);
          if (!parsedUser || typeof parsedUser !== 'object') {
            localStorage.removeItem('millet_user_profile');
            setUser(null);
            setAddresses([]);
            return;
          }
          if (isSupabaseConfigured) {
            try {
              const res = await fetch('/api/auth/profile', { cache: 'no-store' });
              const json = res.ok ? await res.json() : null;
              if (!active) return;
              if (!json?.authenticated || !json?.profile) {
                localStorage.removeItem('millet_user_profile');
                localStorage.removeItem('millet_user_role');
                localStorage.removeItem('millet_orders');
                setUser(null);
                setRole('customer');
                setAddresses([]);
                return;
              }
              const verifiedUser: Profile = {
                ...parsedUser,
                id: json.profile.id,
                email: json.profile.email || parsedUser.email,
                full_name:
                  json.profile.full_name ||
                  parsedUser.full_name ||
                  json.profile.email?.split('@')[0] ||
                  'Customer',
                avatar_url: json.profile.avatar_url ?? parsedUser.avatar_url,
                role: json.profile.role,
              };
              setUser(verifiedUser);
              setRole(verifiedUser.role);
              localStorage.setItem('millet_user_role', verifiedUser.role);
              localStorage.setItem('millet_user_profile', JSON.stringify(verifiedUser));
              const savedAddresses = localStorage.getItem(getAddressKey(verifiedUser.id));
              setAddresses(savedAddresses ? JSON.parse(savedAddresses) : []);
              return;
            } catch {
              // Fall back to cached user only on network hiccup
            }
          }

          if (!active) return;
          setUser(parsedUser);
          if (savedRole) setRole(savedRole);
          const savedAddresses = localStorage.getItem(getAddressKey(parsedUser?.id));
          setAddresses(savedAddresses ? JSON.parse(savedAddresses) : []);
        } else {
          setUser(null);
          setAddresses([]);
        }
      } catch {
        setUser(null);
        setAddresses([]);
      } finally {
        if (active) setIsLoading(false);
      }
    };

    initAuth();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    const loadAddresses = async () => {
      try {
        if (!user?.id) {
          setAddresses([]);
          return;
        }
        const savedAddresses = localStorage.getItem(getAddressKey(user.id));
        if (savedAddresses) {
          setAddresses(JSON.parse(savedAddresses));
        }
        if (isSupabaseConfigured && user.role !== 'admin') {
          const res = await fetch('/api/auth/addresses', { cache: 'no-store' });
          if (res.ok && active) {
            const json = await res.json();
            if (Array.isArray(json.addresses)) {
              setAddresses(json.addresses);
              localStorage.setItem(getAddressKey(user.id), JSON.stringify(json.addresses));
            }
          }
        }
      } catch {
        if (active) setAddresses([]);
      }
    };
    loadAddresses();
    return () => {
      active = false;
    };
  }, [user?.id, user?.role]);

  const login = async (
    credentials: { email?: string; phone?: string; username?: string; password?: string },
    targetRole: UserRole = 'customer',
    name?: string
  ): Promise<Profile> => {
    setIsLoading(true);
    await new Promise((res) => setTimeout(res, 200));

    const cleanEmail = credentials.email?.trim() || undefined;
    const cleanPhone = credentials.phone?.trim() || undefined;
    const cleanUsername = credentials.username?.trim() || undefined;

    if (isSupabaseConfigured) {
      const res = await fetch('/api/auth/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'login',
          email: cleanEmail,
          phone: cleanPhone,
          username: cleanUsername,
          password: credentials.password,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.profile) {
        setIsLoading(false);
        throw new Error(json.error || 'No account found. Please create an account first.');
      }

      const loggedInUser = json.profile as Profile;
      setUser(loggedInUser);
      setRole(loggedInUser.role);
      localStorage.setItem('millet_user_role', loggedInUser.role);
      localStorage.setItem('millet_user_profile', JSON.stringify(loggedInUser));
      setIsLoading(false);
      triggerSignInAnimation(loggedInUser.full_name);
      return loggedInUser;
    }

    if (targetRole === 'admin' || cleanUsername) {
      setIsLoading(false);
      throw new Error('Server authentication is required for admin access.');
    }

    // Format display name from input, email username, or fallback for phone login
    const displayName =
      name?.trim() ||
      (cleanEmail
        ? cleanEmail
          .split('@')[0]
          .replace(/[._]/g, ' ')
          .replace(/\b\w/g, (c) => c.toUpperCase())
        : 'Customer');

    const loggedInUser: Profile = {
      id: `user-${Date.now()}`,
      email: cleanEmail,
      phone: cleanPhone,
      full_name: displayName,
      role: targetRole,
      created_at: new Date().toISOString(),
    };

    setUser(loggedInUser);
    setRole(targetRole);
    localStorage.setItem('millet_user_role', targetRole);
    localStorage.setItem('millet_user_profile', JSON.stringify(loggedInUser));
    setIsLoading(false);
    triggerSignInAnimation(loggedInUser.full_name);
    return loggedInUser;
  };

  const signup = async (
    credentials: { email?: string; phone?: string; password?: string; name: string },
    targetRole: UserRole = 'customer'
  ) => {
    setIsLoading(true);
    const cleanEmail = credentials.email?.trim() || undefined;
    const cleanPhone = credentials.phone?.trim() || undefined;

    if (isSupabaseConfigured) {
      const res = await fetch('/api/auth/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'signup',
          email: cleanEmail,
          phone: cleanPhone,
          password: credentials.password,
          name: credentials.name.trim(),
          role: targetRole,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.profile) {
        setIsLoading(false);
        throw new Error(json.error || 'Could not create account.');
      }

      const newUser = json.profile as Profile;
      setUser(newUser);
      setRole(newUser.role);
      localStorage.setItem('millet_user_role', newUser.role);
      localStorage.setItem('millet_user_profile', JSON.stringify(newUser));
      setIsLoading(false);
      triggerSignInAnimation(newUser.full_name);
      return;
    }

    await new Promise((res) => setTimeout(res, 200));
    const newUser: Profile = {
      id: `user-${Date.now()}`,
      email: cleanEmail,
      phone: cleanPhone,
      full_name: credentials.name.trim(),
      role: targetRole,
      created_at: new Date().toISOString(),
    };
    setUser(newUser);
    setRole(targetRole);
    localStorage.setItem('millet_user_role', targetRole);
    localStorage.setItem('millet_user_profile', JSON.stringify(newUser));
    setIsLoading(false);
    triggerSignInAnimation(newUser.full_name);
  };

  const logout = () => {
    setShowSignOutConfirm(true);
  };

  const confirmLogout = () => {
    setShowSignOutConfirm(false);
    setAuthTransition({ type: 'signout', name: user?.full_name });
    supabase?.auth.signOut().catch(() => {});
    fetch('/api/auth/profile', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'logout',pushToken:localStorage.getItem('millet_push_device') }),keepalive:true,
    }).catch(() => {});
    setTimeout(() => {
      localStorage.removeItem('millet_push_device');
      setUser(null);
      setRole('customer');
      localStorage.removeItem('millet_user_profile');
      localStorage.removeItem('millet_user_role');
      localStorage.removeItem('millet_orders');
      try {
        sessionStorage.removeItem('millet_checkout_draft');
        sessionStorage.removeItem('millet_profile_state');
        sessionStorage.removeItem('millet_admin_state');
      } catch {}
      setAuthTransition(null);
      router.push('/auth/login');
    }, 700);
  };

  const deleteAccount = async () => {
    if (!user) return;
    if (isSupabaseConfigured) {
      const res = await fetch('/api/auth/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete', id: user.id, email: user.email }),
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new Error(json.error || 'Could not delete account.');
      }
    }
    localStorage.removeItem('millet_user_profile');
    localStorage.removeItem('millet_user_role');
    localStorage.removeItem('millet_orders');
    localStorage.removeItem(getAddressKey(user.id));
    try {
      sessionStorage.removeItem('millet_checkout_draft');
      sessionStorage.removeItem('millet_profile_state');
      sessionStorage.removeItem('millet_admin_state');
    } catch {}
    setAddresses([]);
    setUser(null);
  };

  const switchRole = (newRole: UserRole) => {
    setRole(newRole);
    localStorage.setItem('millet_user_role', newRole);
    if (user) {
      const updated = { ...user, role: newRole };
      setUser(updated);
      localStorage.setItem('millet_user_profile', JSON.stringify(updated));
    }
  };

  const addAddress = (addrData: Omit<Address, 'id' | 'user_id'>) => {
    const formattedStreet =
      addrData.street_address ||
      [addrData.room_number, addrData.block_wing, addrData.floor, addrData.building_name]
        .filter(Boolean)
        .join(', ');

    const newAddr: Address = {
      ...addrData,
      street_address: formattedStreet,
      id: `addr-${Date.now()}`,
      user_id: user?.id || 'guest',
      is_default: addresses.length === 0 || addrData.is_default,
    };

    let updated = [...addresses];
    if (newAddr.is_default) {
      updated = updated.map((a) => ({ ...a, is_default: false }));
    }
    updated.push(newAddr);
    setAddresses(updated);
    localStorage.setItem(getAddressKey(user?.id), JSON.stringify(updated));

    if (isSupabaseConfigured && user?.id) {
      fetch('/api/auth/addresses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'add', address: newAddr }),
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((json) => {
          if (json?.address) {
            setAddresses((prev) => {
              const synced = prev.map((a) => (a.id === newAddr.id ? json.address : a));
              localStorage.setItem(getAddressKey(user.id), JSON.stringify(synced));
              return synced;
            });
          }
        })
        .catch(() => {});
    }
  };

  const setSingleAddress = (addrData: Omit<Address, 'id' | 'user_id'>) => {
    const formattedStreet =
      addrData.street_address ||
      [addrData.room_number, addrData.block_wing, addrData.floor, addrData.building_name]
        .filter(Boolean)
        .join(', ');

    const newAddr: Address = {
      ...addrData,
      street_address: formattedStreet,
      id: `addr-${Date.now()}`,
      user_id: user?.id || 'guest',
      is_default: true,
    };

    const updated = [newAddr];
    setAddresses(updated);
    localStorage.setItem(getAddressKey(user?.id), JSON.stringify(updated));

    if (isSupabaseConfigured && user?.id) {
      fetch('/api/auth/addresses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'setSingle', address: newAddr }),
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((json) => {
          if (json?.address) {
            const synced = [json.address];
            setAddresses(synced);
            localStorage.setItem(getAddressKey(user.id), JSON.stringify(synced));
          }
        })
        .catch(() => {});
    }
  };

  const setDefaultAddress = (id: string) => {
    const updated = addresses.map((a) => ({
      ...a,
      is_default: a.id === id,
    }));
    setAddresses(updated);
    localStorage.setItem(getAddressKey(user?.id), JSON.stringify(updated));

    if (isSupabaseConfigured && user?.id) {
      fetch('/api/auth/addresses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'setDefault', id }),
      }).catch(() => {});
    }
  };

  const deleteAddress = (id: string) => {
    const updated = addresses.filter((a) => a.id !== id);
    if (updated.length > 0 && !updated.some((a) => a.is_default)) {
      updated[0].is_default = true;
    }
    setAddresses(updated);
    localStorage.setItem(getAddressKey(user?.id), JSON.stringify(updated));

    if (isSupabaseConfigured && user?.id) {
      fetch('/api/auth/addresses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete', id }),
      }).catch(() => {});
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        role,
        addresses,
        isLoading,
        login,
        signup,
        logout,
        deleteAccount,
        switchRole,
        addAddress,
        setSingleAddress,
        setDefaultAddress,
        deleteAddress,
      }}
    >
      {children}

      {/* Sign Out Disclaimer Confirmation Modal */}
      {showSignOutConfirm && (
        <div
          onClick={() => setShowSignOutConfirm(false)}
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-150"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[340px] rounded-3xl bg-white dark:bg-[#121215] border border-zinc-200/80 dark:border-zinc-800 p-6 shadow-2xl text-center space-y-5 animate-in zoom-in-95 duration-150"
          >
            <div className="mx-auto w-11 h-11 rounded-2xl bg-red-500/10 border border-red-500/20 flex items-center justify-center text-red-500">
              <LogOut className="w-5 h-5" />
            </div>

            <div className="space-y-1.5">
              <h3 className="text-base font-bold tracking-tight text-zinc-900 dark:text-white">
                Sign out of MILLET CAFE?
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                You&apos;ll need to sign back in to access your order history and saved locations.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setShowSignOutConfirm(false)}
                className="w-full py-2.5 rounded-full text-xs font-semibold border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800/70 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmLogout}
                className="w-full py-2.5 rounded-full text-xs font-semibold bg-red-600 text-white hover:bg-red-700 transition-colors shadow-sm"
              >
                Sign Out
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Minimal Sign In / Sign Out Toast */}
      {authTransition && (
        <div className="fixed top-5 left-1/2 -translate-x-1/2 z-[110] pointer-events-none max-w-[calc(100vw-2rem)] animate-in fade-in slide-in-from-top-3 duration-200">
          <div className="flex items-center gap-2.5 px-4 py-2.5 rounded-full bg-white/95 dark:bg-zinc-900/95 backdrop-blur-md border border-zinc-200 dark:border-zinc-800 shadow-lg">
            <span
              className={`w-2 h-2 shrink-0 rounded-full ${authTransition.type === 'signin'
                  ? 'bg-emerald-500'
                  : 'bg-zinc-400 dark:bg-zinc-500'
                }`}
            />
            <span className="text-xs font-medium text-zinc-900 dark:text-zinc-100 truncate">
              {authTransition.type === 'signin'
                ? `Signed in${authTransition.name ? ` as ${authTransition.name}` : ''}`
                : 'Signed out'}
            </span>
          </div>
        </div>
      )}
    </AuthContext.Provider>
  );
}

// A streamed dashboard can hydrate after the provider has restored a cached profile.
// Keep each boundary's first render consistent with the server loading state.
const subscribe = () => () => {};
const clientReady = () => true;
const serverReady = () => false;

export function useAuth(): AuthContextType {
  const hydrated = React.useSyncExternalStore(subscribe, clientReady, serverReady);
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  if (!hydrated && !context.isLoading) {
    return { ...context, user: null, role: 'customer', addresses: [], isLoading: true };
  }
  return context;
}
