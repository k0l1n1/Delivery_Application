'use client';

import React, { createContext, useContext, useState, useEffect } from 'react';
import { Restaurant, FoodItem, Coupon } from '@/types/database';
import { MOCK_RESTAURANTS, MOCK_COUPONS, DELIVERY_LOCATIONS } from '@/lib/data/mock-data';

export interface SiteSettings {
  brandName: string;
  menuTitle: string;
  footerTagline: string;
  operatingHours: string;
  deliveryLocations: string[];
}

const DEFAULT_SITE_SETTINGS: SiteSettings = {
  brandName: 'MILLET CAFE',
  menuTitle: 'Food Menu',
  footerTagline:
    'Organic millet bowls, curated wholesome combos, stone-ground rolls, and cold-pressed drinks delivered straight to your campus desk, building, and study hub.',
  operatingHours: 'Operating 7:00 AM – 11:00 PM • Fast campus-wide delivery.',
  deliveryLocations: DELIVERY_LOCATIONS,
};

interface MenuContextType {
  restaurants: Restaurant[];
  coupons: Coupon[];
  siteSettings: SiteSettings;
  addMenuItem: (item: Omit<FoodItem, 'id' | 'slug'> & { restaurant_id?: string }) => void;
  updateMenuItem: (id: string, updates: Partial<FoodItem>) => void;
  deleteMenuItem: (id: string) => void;
  updateOutlet: (id: string, updates: Partial<Restaurant>) => void;
  updateSiteSettings: (updates: Partial<SiteSettings>) => void;
  addCoupon: (coupon: Omit<Coupon, 'id'>) => void;
  updateCoupon: (id: string, updates: Partial<Coupon>) => void;
  deleteCoupon: (id: string) => void;
  toggleCoupon: (id: string) => void;
}

const MenuContext = createContext<MenuContextType | undefined>(undefined);

const RESTAURANTS_STORAGE_KEY = 'millet_menu_restaurants';
const COUPONS_STORAGE_KEY = 'millet_menu_coupons';
const SETTINGS_STORAGE_KEY = 'millet_site_settings';

export function MenuProvider({ children }: { children: React.ReactNode }) {
  const [restaurants, setRestaurants] = useState<Restaurant[]>(MOCK_RESTAURANTS);
  const [coupons, setCoupons] = useState<Coupon[]>(MOCK_COUPONS);
  const [siteSettings, setSiteSettings] = useState<SiteSettings>(DEFAULT_SITE_SETTINGS);

  useEffect(() => {
    try {
      const savedRestaurants = localStorage.getItem(RESTAURANTS_STORAGE_KEY);
      if (savedRestaurants) {
        const parsed = JSON.parse(savedRestaurants);
        if (Array.isArray(parsed) && parsed.length > 0) {
          if (parsed.length > 1) {
            // Consolidate legacy multi-outlet cache into the single MILLET CAFE outlet
            const allItems = parsed.flatMap((r: Restaurant) => r.items || []);
            const single = [{ ...parsed[0], items: allItems }];
            setRestaurants(single);
            localStorage.setItem(RESTAURANTS_STORAGE_KEY, JSON.stringify(single));
          } else {
            setRestaurants(parsed);
          }
        }
      }
      const savedCoupons = localStorage.getItem(COUPONS_STORAGE_KEY);
      if (savedCoupons) {
        const parsedCoupons = JSON.parse(savedCoupons);
        if (Array.isArray(parsedCoupons)) {
          setCoupons(parsedCoupons);
        }
      }
      const savedSettings = localStorage.getItem(SETTINGS_STORAGE_KEY);
      if (savedSettings) {
        const parsedSettings = JSON.parse(savedSettings);
        if (parsedSettings && typeof parsedSettings === 'object') {
          setSiteSettings({ ...DEFAULT_SITE_SETTINGS, ...parsedSettings });
        }
      }
    } catch {
      // Fallback to defaults
    }
  }, []);

  const persistRestaurants = (updated: Restaurant[]) => {
    setRestaurants(updated);
    localStorage.setItem(RESTAURANTS_STORAGE_KEY, JSON.stringify(updated));
  };

  const persistCoupons = (updated: Coupon[]) => {
    setCoupons(updated);
    localStorage.setItem(COUPONS_STORAGE_KEY, JSON.stringify(updated));
  };

  const addMenuItem = (
    itemData: Omit<FoodItem, 'id' | 'slug'> & { restaurant_id?: string }
  ) => {
    const targetRestId = itemData.restaurant_id || restaurants[0]?.id || 'millet-main';
    const slugBase = itemData.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');

    const newItem: FoodItem = {
      ...itemData,
      id: `item-${Date.now()}`,
      restaurant_id: targetRestId,
      slug: `${slugBase}-${Date.now().toString().slice(-4)}`,
    };

    const updated = restaurants.map((r) =>
      r.id === targetRestId
        ? { ...r, items: [newItem, ...(r.items || [])] }
        : r
    );
    persistRestaurants(updated);
  };

  const updateMenuItem = (id: string, updates: Partial<FoodItem>) => {
    const updated = restaurants.map((r) => ({
      ...r,
      items: (r.items || []).map((item) =>
        item.id === id ? { ...item, ...updates } : item
      ),
    }));
    persistRestaurants(updated);
  };

  const deleteMenuItem = (id: string) => {
    const updated = restaurants.map((r) => ({
      ...r,
      items: (r.items || []).filter((item) => item.id !== id),
    }));
    persistRestaurants(updated);
  };

  const updateOutlet = (id: string, updates: Partial<Restaurant>) => {
    const updated = restaurants.map((r) => (r.id === id ? { ...r, ...updates } : r));
    persistRestaurants(updated);
  };

  const updateSiteSettings = (updates: Partial<SiteSettings>) => {
    const updated = { ...siteSettings, ...updates };
    setSiteSettings(updated);
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(updated));
  };

  const addCoupon = (couponData: Omit<Coupon, 'id'>) => {
    const created: Coupon = {
      ...couponData,
      id: `cp-${Date.now()}`,
    };
    persistCoupons([created, ...coupons]);
  };

  const updateCoupon = (id: string, updates: Partial<Coupon>) => {
    const updated = coupons.map((c) => (c.id === id ? { ...c, ...updates } : c));
    persistCoupons(updated);
  };

  const deleteCoupon = (id: string) => {
    const updated = coupons.filter((c) => c.id !== id);
    persistCoupons(updated);
  };

  const toggleCoupon = (id: string) => {
    const updated = coupons.map((c) =>
      c.id === id ? { ...c, is_active: !c.is_active } : c
    );
    persistCoupons(updated);
  };

  return (
    <MenuContext.Provider
      value={{
        restaurants,
        coupons,
        siteSettings,
        addMenuItem,
        updateMenuItem,
        deleteMenuItem,
        updateOutlet,
        updateSiteSettings,
        addCoupon,
        updateCoupon,
        deleteCoupon,
        toggleCoupon,
      }}
    >
      {children}
    </MenuContext.Provider>
  );
}

export function useMenu() {
  const context = useContext(MenuContext);
  if (!context) {
    throw new Error('useMenu must be used within a MenuProvider');
  }
  return context;
}
