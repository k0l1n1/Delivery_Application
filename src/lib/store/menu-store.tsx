'use client';

import React, { createContext, useContext, useState, useEffect } from 'react';
import { Restaurant, FoodItem, Coupon } from '@/types/database';
import { MOCK_RESTAURANTS, MOCK_COUPONS, DELIVERY_LOCATIONS } from '@/lib/data/mock-data';
import { supabase, isSupabaseConfigured } from '@/lib/supabase/client';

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
  addOutlet: (outlet: {
    name: string;
    address: string;
    delivery_fee: number;
    minimum_order: number;
    opening_time?: string;
    closing_time?: string;
  }) => void;
  deleteOutlet: (id: string) => void;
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

    if (isSupabaseConfigured && supabase) {
      (async () => {
        try {
          const [{ data: restData }, { data: itemData }, { data: couponData }] = await Promise.all([
            supabase.from('restaurants').select('*').order('created_at', { ascending: true }),
            supabase.from('food_items').select('*').order('created_at', { ascending: false }),
            supabase.from('coupons').select('*').order('created_at', { ascending: false }),
          ]);

          if (restData && restData.length > 0) {
            const hydrated: Restaurant[] = restData.map((r: Restaurant) => ({
              ...r,
              items: (itemData || []).filter((item: FoodItem) => item.restaurant_id === r.id),
            }));
            setRestaurants(hydrated);
            localStorage.setItem(RESTAURANTS_STORAGE_KEY, JSON.stringify(hydrated));
          }

          if (couponData && couponData.length > 0) {
            setCoupons(couponData as Coupon[]);
            localStorage.setItem(COUPONS_STORAGE_KEY, JSON.stringify(couponData));
          }
        } catch {
          // Keep localStorage fallback on network error
        }
      })();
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

    if (isSupabaseConfigured && supabase) {
      const { id: _localId, ...dbPayload } = newItem;
      supabase
        .from('food_items')
        .insert(dbPayload)
        .select()
        .single()
        .then(({ data }) => {
          if (data) {
            setRestaurants((prev) => {
              const synced = prev.map((r) =>
                r.id === targetRestId
                  ? { ...r, items: (r.items || []).map((it) => (it.id === newItem.id ? (data as FoodItem) : it)) }
                  : r
              );
              localStorage.setItem(RESTAURANTS_STORAGE_KEY, JSON.stringify(synced));
              return synced;
            });
          }
        });
    }
  };

  const updateMenuItem = (id: string, updates: Partial<FoodItem>) => {
    const updated = restaurants.map((r) => ({
      ...r,
      items: (r.items || []).map((item) =>
        item.id === id ? { ...item, ...updates } : item
      ),
    }));
    persistRestaurants(updated);

    if (isSupabaseConfigured && supabase) {
      supabase.from('food_items').update(updates).eq('id', id).then(() => {});
    }
  };

  const deleteMenuItem = (id: string) => {
    const updated = restaurants.map((r) => ({
      ...r,
      items: (r.items || []).filter((item) => item.id !== id),
    }));
    persistRestaurants(updated);

    if (isSupabaseConfigured && supabase) {
      supabase.from('food_items').delete().eq('id', id).then(() => {});
    }
  };

  const updateOutlet = (id: string, updates: Partial<Restaurant>) => {
    const updated = restaurants.map((r) => (r.id === id ? { ...r, ...updates } : r));
    persistRestaurants(updated);

    if (isSupabaseConfigured && supabase) {
      const { items: _items, ...dbUpdates } = updates;
      if (Object.keys(dbUpdates).length > 0) {
        supabase.from('restaurants').update(dbUpdates).eq('id', id).then(() => {});
      }
    }
  };

  const addOutlet = (outletData: {
    name: string;
    address: string;
    delivery_fee: number;
    minimum_order: number;
    opening_time?: string;
    closing_time?: string;
  }) => {
    const slugBase = outletData.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
    const newOutlet: Restaurant = {
      id: `outlet-${Date.now()}`,
      name: outletData.name,
      slug: `${slugBase}-${Date.now().toString().slice(-4)}`,
      description: 'Organic millet bowls, curated wholesome combos, and cold-pressed drinks.',
      cover_image: 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=1200&q=80',
      rating: 4.8,
      rating_count: 100,
      delivery_time_min: 15,
      delivery_time_max: 25,
      delivery_fee: outletData.delivery_fee,
      minimum_order: outletData.minimum_order,
      price_range: '₹',
      address: outletData.address,
      city: 'Campus',
      is_active: true,
      is_verified: true,
      opening_time: outletData.opening_time || '11:00:00',
      closing_time: outletData.closing_time || '23:30:00',
      cuisines: ['Millet Bowls', 'Combos', 'Cold-Pressed Drinks'],
      items: [],
    };
    persistRestaurants([...restaurants, newOutlet]);

    if (isSupabaseConfigured && supabase) {
      const { id: _localId, items: _items, ...dbPayload } = newOutlet;
      supabase
        .from('restaurants')
        .insert(dbPayload)
        .select()
        .single()
        .then(({ data }) => {
          if (data) {
            setRestaurants((prev) => {
              const synced = prev.map((r) =>
                r.id === newOutlet.id ? { ...(data as Restaurant), items: [] } : r
              );
              localStorage.setItem(RESTAURANTS_STORAGE_KEY, JSON.stringify(synced));
              return synced;
            });
          }
        });
    }
  };

  const deleteOutlet = (id: string) => {
    if (restaurants.length <= 1) return;
    const updated = restaurants.filter((r) => r.id !== id);
    persistRestaurants(updated);

    if (isSupabaseConfigured && supabase) {
      supabase.from('restaurants').delete().eq('id', id).then(() => {});
    }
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

    if (isSupabaseConfigured && supabase) {
      supabase
        .from('coupons')
        .insert(couponData)
        .select()
        .single()
        .then(({ data }) => {
          if (data) {
            setCoupons((prev) => {
              const synced = prev.map((c) => (c.id === created.id ? (data as Coupon) : c));
              localStorage.setItem(COUPONS_STORAGE_KEY, JSON.stringify(synced));
              return synced;
            });
          }
        });
    }
  };

  const updateCoupon = (id: string, updates: Partial<Coupon>) => {
    const updated = coupons.map((c) => (c.id === id ? { ...c, ...updates } : c));
    persistCoupons(updated);

    if (isSupabaseConfigured && supabase) {
      supabase.from('coupons').update(updates).eq('id', id).then(() => {});
    }
  };

  const deleteCoupon = (id: string) => {
    const updated = coupons.filter((c) => c.id !== id);
    persistCoupons(updated);

    if (isSupabaseConfigured && supabase) {
      supabase.from('coupons').delete().eq('id', id).then(() => {});
    }
  };

  const toggleCoupon = (id: string) => {
    const target = coupons.find((c) => c.id === id);
    const updated = coupons.map((c) =>
      c.id === id ? { ...c, is_active: !c.is_active } : c
    );
    persistCoupons(updated);

    if (isSupabaseConfigured && supabase && target) {
      supabase.from('coupons').update({ is_active: !target.is_active }).eq('id', id).then(() => {});
    }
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
        addOutlet,
        deleteOutlet,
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
