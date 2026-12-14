'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useCart } from '@/lib/store/cart-store';
import { useAuth } from '@/lib/store/auth-context';
import { useMenu } from '@/lib/store/menu-store';
import {
  ShoppingBag,
  Building2,
  User,
  ChevronDown,
  Clock,
  LogOut,
  Settings,
  Package,
} from 'lucide-react';

export default function Navbar() {
  const { itemCount } = useCart();
  const { user, logout } = useAuth();
  const { siteSettings } = useMenu();
  const [userDropdownOpen, setUserDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setUserDropdownOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setUserDropdownOpen(false);
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleEsc);
    };
  }, []);

  return (
    <header className="sticky top-0 z-40 bg-white/95 dark:bg-[#0A0A0A]/95 backdrop-blur-md border-b border-[#E8E2D5] dark:border-noir-800 transition-colors">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-3 items-center h-20">
          {/* Left: Minimal Navigation Links (Menu, Location, About) */}
          <nav className="flex items-center gap-5 sm:gap-7">
            <Link
              href="/"
              className="text-xs sm:text-sm font-medium text-noir-700 dark:text-noir-300 hover:text-black dark:hover:text-white transition-colors"
            >
              Menu
            </Link>
            <a
              href="#location"
              onClick={(e) => {
                const el = document.getElementById('location');
                if (el) {
                  e.preventDefault();
                  el.scrollIntoView({ behavior: 'smooth' });
                }
              }}
              className="text-xs sm:text-sm font-medium text-noir-700 dark:text-noir-300 hover:text-black dark:hover:text-white transition-colors"
            >
              Location
            </a>
            <Link
              href="/#about"
              className="text-xs sm:text-sm font-medium text-noir-700 dark:text-noir-300 hover:text-black dark:hover:text-white transition-colors"
            >
              About
            </Link>
          </nav>

          {/* Center: Brand Wordmark */}
          <div className="flex justify-center">
            <Link href="/" className="flex items-center gap-2 group flex-shrink-0">
              <span className="font-mono text-lg sm:text-2xl font-black tracking-widest text-black dark:text-white transition-colors whitespace-nowrap">
                {siteSettings.brandName}
              </span>
            </Link>
          </div>

          {/* Right: Cart & Account */}
          <div className="flex items-center justify-end gap-2.5 sm:gap-3.5">
            {/* Cart Option (hidden for admin) */}
            {user?.role !== 'admin' && (
              <Link
                href="/cart"
                className="relative p-2.5 rounded-full border border-noir-200 dark:border-noir-800 bg-white dark:bg-noir-900 hover:bg-noir-50 dark:hover:bg-noir-800 transition-colors flex items-center justify-center text-black dark:text-white"
                aria-label="View Food Cart"
              >
                <ShoppingBag className="w-4 h-4 sm:w-5 sm:h-5" />
                {itemCount > 0 && (
                  <span className="absolute -top-1 -right-1 bg-[#F5C443] text-[#1A1714] text-[11px] font-mono font-bold h-5 w-5 rounded-full flex items-center justify-center border-2 border-white dark:border-black shadow-sm">
                    {itemCount}
                  </span>
                )}
              </Link>
            )}

            {/* Account Option */}
            {user ? (
              <div className="relative" ref={dropdownRef}>
                <button
                  onClick={() => setUserDropdownOpen(!userDropdownOpen)}
                  className="flex items-center gap-2 p-1.5 pl-2.5 rounded-full border border-noir-200 dark:border-noir-800 bg-noir-50 dark:bg-noir-900 hover:bg-noir-100 dark:hover:bg-noir-800 transition-colors"
                >
                  <span className="text-xs font-medium text-black dark:text-white hidden sm:inline">
                    {user.full_name.split(' ')[0]}
                  </span>
                  <div className="w-7 h-7 rounded-full bg-black text-white dark:bg-white dark:text-black flex items-center justify-center text-xs font-bold font-mono">
                    {user.full_name.charAt(0)}
                  </div>
                  <ChevronDown className="w-3.5 h-3.5 text-noir-500" />
                </button>

                {userDropdownOpen && (
                  <div className="absolute right-0 mt-2 w-60 bg-white dark:bg-noir-900 border border-noir-200 dark:border-noir-800 rounded-2xl shadow-elevated p-2 z-50">
                    <div className="px-3 py-2 border-b border-noir-100 dark:border-noir-800">
                      <p className="text-xs font-semibold text-black dark:text-white">{user.full_name}</p>
                      {user.email && (
                        <p className="text-[11px] text-noir-500 dark:text-noir-400 truncate font-mono">
                          {user.email}
                        </p>
                      )}
                      {user.phone && (
                        <p className="text-[11px] text-noir-500 dark:text-noir-400 truncate font-mono">
                          {user.phone}
                        </p>
                      )}
                    </div>

                    <div className="py-1">
                      {user.role !== 'admin' && (
                        <>
                          <Link
                            href="/profile"
                            onClick={() => setUserDropdownOpen(false)}
                            className="flex items-center gap-2.5 px-3 py-2 text-xs text-noir-800 dark:text-noir-200 hover:bg-noir-100 dark:hover:bg-noir-800 rounded-lg transition-colors"
                          >
                            <User className="w-4 h-4 text-noir-500" />
                            Profile & Locations
                          </Link>
                          <Link
                            href="/profile#orders"
                            onClick={() => setUserDropdownOpen(false)}
                            className="flex items-center gap-2.5 px-3 py-2 text-xs text-noir-800 dark:text-noir-200 hover:bg-noir-100 dark:hover:bg-noir-800 rounded-lg transition-colors"
                          >
                            <Package className="w-4 h-4 text-noir-500" />
                            Order History
                          </Link>
                        </>
                      )}
                      {(user.role === 'restaurant_owner' || user.role === 'admin') && (
                        <Link
                          href="/restaurant/dashboard"
                          onClick={() => setUserDropdownOpen(false)}
                          className="flex items-center gap-2.5 px-3 py-2 text-xs text-noir-800 dark:text-noir-200 hover:bg-noir-100 dark:hover:bg-noir-800 rounded-lg transition-colors"
                        >
                          <Clock className="w-4 h-4 text-noir-500" />
                          Kitchen Dashboard
                        </Link>
                      )}
                      {(user.role === 'delivery_partner' || user.role === 'admin') && (
                        <Link
                          href="/delivery/dashboard"
                          onClick={() => setUserDropdownOpen(false)}
                          className="flex items-center gap-2.5 px-3 py-2 text-xs text-noir-800 dark:text-noir-200 hover:bg-noir-100 dark:hover:bg-noir-800 rounded-lg transition-colors"
                        >
                          <Building2 className="w-4 h-4 text-noir-500" />
                          Courier Dashboard
                        </Link>
                      )}
                      {user.role === 'admin' && (
                        <Link
                          href="/admin/dashboard"
                          onClick={() => setUserDropdownOpen(false)}
                          className="flex items-center gap-2.5 px-3 py-2 text-xs text-noir-800 dark:text-noir-200 hover:bg-noir-100 dark:hover:bg-noir-800 rounded-lg transition-colors"
                        >
                          <Settings className="w-4 h-4 text-noir-500" />
                          Admin Dashboard
                        </Link>
                      )}
                    </div>

                    <div className="pt-1 border-t border-noir-100 dark:border-noir-800">
                      <button
                        onClick={() => {
                          logout();
                          setUserDropdownOpen(false);
                        }}
                        className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg transition-colors"
                      >
                        <LogOut className="w-4 h-4" />
                        Sign Out
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <Link
                href="/auth/login"
                className="px-4 py-2 text-xs font-semibold text-black dark:text-white hover:bg-noir-100 dark:hover:bg-noir-900 border border-noir-300 dark:border-noir-700 rounded-full transition-colors"
              >
                Sign In
              </Link>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
