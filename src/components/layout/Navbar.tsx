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
  Menu,
  X,
} from 'lucide-react';

export default function Navbar() {
  const { itemCount } = useCart();
  const { user, logout } = useAuth();
  const { siteSettings } = useMenu();
  const [userDropdownOpen, setUserDropdownOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setAvatarFailed(false);
  }, [user?.avatar_url]);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setUserDropdownOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setUserDropdownOpen(false);
        setMobileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleEsc);
    };
  }, []);

  return (
    <header
      style={{
        paddingTop: 'max(env(safe-area-inset-top, 0px), var(--safe-area-inset-top, 0px))',
      }}
      className="sticky top-0 z-40 bg-white/95 dark:bg-[#0A0A0A]/95 backdrop-blur-md border-b border-[#E8E2D5] dark:border-noir-800 transition-colors"
    >
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
        <div className="grid grid-cols-[1fr_auto_1fr] items-center h-16 sm:h-20 gap-2">
          {/* Left: Mobile Menu Toggle + Desktop Navigation Links */}
          <div className="flex items-center">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-nav-drawer"
              className="md:hidden inline-flex items-center justify-center w-10 h-10 -ml-1.5 rounded-full text-[#1A1714] hover:bg-[#F2EFE7] transition-colors"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>

            <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-7">
              <Link
                href="/"
                className="text-sm font-medium text-noir-700 dark:text-noir-300 hover:text-black dark:hover:text-white transition-colors"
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
                className="text-sm font-medium text-noir-700 dark:text-noir-300 hover:text-black dark:hover:text-white transition-colors"
              >
                Location
              </a>
              <Link
                href="/#about"
                className="text-sm font-medium text-noir-700 dark:text-noir-300 hover:text-black dark:hover:text-white transition-colors"
              >
                About
              </Link>
            </nav>
          </div>

          {/* Center: Brand Wordmark */}
          <div className="flex justify-center min-w-0">
            <Link href="/" className="flex items-center gap-2 group min-w-0">
              <span className="font-mono text-base sm:text-xl md:text-2xl font-black tracking-wider sm:tracking-widest text-black dark:text-white transition-colors truncate max-w-[170px] sm:max-w-none">
                {siteSettings.brandName}
              </span>
            </Link>
          </div>

          {/* Right: Cart & Account */}
          <div className="flex items-center justify-end gap-2 sm:gap-3.5">
            {/* Cart Option (hidden for admin) */}
            {user?.role !== 'admin' && (
              <Link
                href="/cart"
                className="relative min-w-[40px] min-h-[40px] p-2.5 rounded-full border border-noir-200 dark:border-noir-800 bg-white dark:bg-noir-900 hover:bg-noir-50 dark:hover:bg-noir-800 transition-colors flex items-center justify-center text-black dark:text-white"
                aria-label={`View Food Cart (${itemCount} items)`}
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
            {user ? (() => {
              const safeName = (user.full_name || user.email?.split('@')[0] || 'User').trim() || 'User';
              return (
              <div className="relative" ref={dropdownRef}>
                <button
                  type="button"
                  onClick={() => setUserDropdownOpen(!userDropdownOpen)}
                  aria-label="Account menu"
                  aria-expanded={userDropdownOpen}
                  className="flex items-center gap-1.5 sm:gap-2 min-h-[40px] p-1 sm:p-1.5 sm:pl-2.5 rounded-full border border-noir-200 dark:border-noir-800 bg-noir-50 dark:bg-noir-900 hover:bg-noir-100 dark:hover:bg-noir-800 transition-colors"
                >
                  <span className="text-xs font-medium text-black dark:text-white hidden sm:inline">
                    {safeName.split(' ')[0]}
                  </span>
                  {user.avatar_url && !avatarFailed ? (
                    <img
                      src={user.avatar_url}
                      alt={safeName}
                      referrerPolicy="no-referrer"
                      onError={() => setAvatarFailed(true)}
                      className="w-7 h-7 rounded-full object-cover border border-[#E8E2D5]"
                    />
                  ) : (
                    <div className="w-7 h-7 rounded-full bg-[#1A1714] text-white flex items-center justify-center text-xs font-bold font-mono">
                      {safeName.charAt(0).toUpperCase()}
                    </div>
                  )}
                  <ChevronDown className="w-3.5 h-3.5 text-noir-500 mr-0.5 hidden sm:block" />
                </button>

                {userDropdownOpen && (
                  <div className="absolute right-0 mt-2 w-60 bg-white dark:bg-noir-900 border border-noir-200 dark:border-noir-800 rounded-2xl shadow-elevated p-2 z-50">
                    <div className="px-3 py-2 border-b border-noir-100 dark:border-noir-800">
                      <p className="text-xs font-semibold text-black dark:text-white">{safeName}</p>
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
              );
            })() : (
              <Link
                href="/auth/login"
                className="px-3.5 sm:px-4 min-h-[40px] inline-flex items-center text-xs font-semibold text-[#1A1714] bg-[#F5C443] hover:bg-[#EAB32E] rounded-full transition-colors whitespace-nowrap"
              >
                Sign In
              </Link>
            )}
          </div>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <nav
          id="mobile-nav-drawer"
          aria-label="Mobile navigation"
          className="md:hidden border-t border-[#E8E2D5] bg-[#FAF8F3] px-4 py-3 space-y-1 animate-in fade-in duration-150"
        >
          <Link
            href="/"
            onClick={() => setMobileMenuOpen(false)}
            className="flex items-center min-h-[44px] px-3 rounded-xl text-sm font-semibold text-[#1A1714] hover:bg-white transition-colors"
          >
            Menu
          </Link>
          <a
            href="#location"
            onClick={(e) => {
              setMobileMenuOpen(false);
              const el = document.getElementById('location');
              if (el) {
                e.preventDefault();
                el.scrollIntoView({ behavior: 'smooth' });
              }
            }}
            className="flex items-center min-h-[44px] px-3 rounded-xl text-sm font-semibold text-[#1A1714] hover:bg-white transition-colors"
          >
            Location
          </a>
          <Link
            href="/#about"
            onClick={() => setMobileMenuOpen(false)}
            className="flex items-center min-h-[44px] px-3 rounded-xl text-sm font-semibold text-[#1A1714] hover:bg-white transition-colors"
          >
            About
          </Link>
        </nav>
      )}
    </header>
  );
}
