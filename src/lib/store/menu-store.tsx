'use client';

import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { Restaurant, FoodItem, Coupon } from '@/types/database';
import { MOCK_RESTAURANTS, MOCK_COUPONS, DELIVERY_LOCATIONS } from '@/lib/data/mock-data';
import { supabase, isSupabaseConfigured } from '@/lib/supabase/client';

export interface SiteSettings {
  brandName: string;
  menuTitle: string;
  footerTagline: string;
  operatingHours: string;
  announcementText: string;
  announcementMessages?: string[];
  courierPhone?: string;
  deliveryLocations: string[];
  locationFees: Record<string, number>; // Fee in paise per location name
}

const DEFAULT_SITE_SETTINGS: SiteSettings = {
  brandName: 'MILLET CAFE',
  menuTitle: 'Food Menu',
  footerTagline:
    'Organic millet bowls, curated wholesome combos, stone-ground rolls, and cold-pressed drinks delivered straight to your campus desk, building, and study hub.',
  operatingHours: 'Operating 7:00 AM – 11:00 PM • Fast campus-wide delivery.',
  announcementText:
    'Fresh organic millet bowls, stone-ground wraps & cold-pressed drinks prepared to order • Check out today’s specials & combo savings!',
  announcementMessages: [
    'Fresh organic millet bowls, stone-ground wraps & cold-pressed drinks prepared to order!',
  ],
  courierPhone: '9447258432',
  deliveryLocations: DELIVERY_LOCATIONS,
  locationFees: {},
};

interface MenuContextType {
  restaurants: Restaurant[];
  coupons: Coupon[];
  siteSettings: SiteSettings;
  addMenuItem: (item: Omit<FoodItem, 'id' | 'slug'> & { restaurant_id?: string }) => void;
  updateMenuItem: (id: string, updates: Partial<FoodItem>) => void;
  deleteMenuItem: (id: string) => void;
  decrementStock: (orderedItems: { food_item_id: string; quantity: number }[]) => void;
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
  addDeliveryLocation: (name: string, feePaise: number) => void;
  updateDeliveryLocationFee: (name: string, feePaise: number) => void;
  removeDeliveryLocation: (name: string) => void;
  getDeliveryFeeForLocation: (locationName?: string, fallbackFee?: number) => number;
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
  const lastMutationAtRef = useRef<number>(0);

  const fetchLatestFromBackend = useCallback(async () => {
    if (!isSupabaseConfigured || !supabase) return;
    const client = supabase;
    try {
      const requestStartedAt = Date.now();
      const [
        { data: restData },
        { data: itemData },
        { data: catData },
        { data: stockCustData },
        { data: couponData },
        settingsRes,
      ] = await Promise.all([
        client.from('restaurants').select('*').order('created_at', { ascending: true }),
        client.from('food_items').select('*').order('created_at', { ascending: false }),
        client.from('food_categories').select('id, name, slug'),
        client.from('food_customizations').select('food_item_id, options').eq('name', '__stock__'),
        client.from('coupons').select('*').order('created_at', { ascending: false }),
        fetch('/api/admin/settings', { cache: 'no-store' })
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null),
      ]);

      // Ignore stale responses if a local admin edit just happened
      if (lastMutationAtRef.current > requestStartedAt) return;

      if (settingsRes?.settings) {
        const merged = {
          ...DEFAULT_SITE_SETTINGS,
          ...settingsRes.settings,
          courierPhone: settingsRes.settings.courierPhone || DEFAULT_SITE_SETTINGS.courierPhone,
          locationFees: settingsRes.settings.locationFees || {},
        };
        setSiteSettings(merged);
        localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(merged));
      }

      const catMap = new Map<string, string>(
        (catData || [])
          .filter((c: { slug?: string }) => c.slug !== '__site_settings__')
          .map((c: { id: string; name: string }) => [c.id, c.name])
      );

      if (restData && restData.length > 0) {
        const stockMap = new Map<string, number | null>();
        (stockCustData || []).forEach(
          (sc: { food_item_id: string; options?: { stock_count?: number }[] }) => {
            const val = sc.options?.[0]?.stock_count;
            if (val !== undefined) stockMap.set(sc.food_item_id, val);
          }
        );

        const hydrated: Restaurant[] = restData.map((r: Restaurant) => ({
          ...r,
          items: (itemData || [])
            .filter((item: FoodItem) => item.restaurant_id === r.id)
            .map((item: FoodItem) => {
              const stockCount =
                item.stock_count !== undefined
                  ? item.stock_count
                  : stockMap.has(item.id)
                  ? stockMap.get(item.id)!
                  : null;
              return {
                ...item,
                stock_count: stockCount,
                is_available:
                  stockCount !== undefined && stockCount !== null && stockCount <= 0
                    ? false
                    : item.is_available,
                category_name:
                  item.category_name ||
                  (item.category_id ? catMap.get(item.category_id) : undefined) ||
                  (item.is_popular ? 'Combo' : item.is_veg ? 'Veg' : 'Non Veg'),
              };
            }),
        }));
        setRestaurants(hydrated);
        localStorage.setItem(RESTAURANTS_STORAGE_KEY, JSON.stringify(hydrated));
      }

      if (Array.isArray(couponData)) {
        setCoupons(couponData as Coupon[]);
        localStorage.setItem(COUPONS_STORAGE_KEY, JSON.stringify(couponData));
      }
    } catch {
      // Keep localStorage fallback on network error
    }
  }, []);

  useEffect(() => {
    try {
      const savedRestaurants = localStorage.getItem(RESTAURANTS_STORAGE_KEY);
      if (savedRestaurants) {
        const parsed = JSON.parse(savedRestaurants);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setRestaurants(parsed);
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
          setSiteSettings({
            ...DEFAULT_SITE_SETTINGS,
            ...parsedSettings,
            courierPhone: parsedSettings.courierPhone || DEFAULT_SITE_SETTINGS.courierPhone,
          });
        }
      }
    } catch {
      // Fallback to defaults
    }

    fetchLatestFromBackend();

    const handleStorage = (e: StorageEvent) => {
      try {
        if (e.key === RESTAURANTS_STORAGE_KEY && e.newValue) {
          const parsed = JSON.parse(e.newValue);
          if (Array.isArray(parsed) && parsed.length > 0) setRestaurants(parsed);
        } else if (e.key === COUPONS_STORAGE_KEY && e.newValue) {
          const parsed = JSON.parse(e.newValue);
          if (Array.isArray(parsed)) setCoupons(parsed);
        } else if (e.key === SETTINGS_STORAGE_KEY && e.newValue) {
          const parsed = JSON.parse(e.newValue);
          if (parsed && typeof parsed === 'object') {
            setSiteSettings({
              ...DEFAULT_SITE_SETTINGS,
              ...parsed,
              courierPhone: parsed.courierPhone || DEFAULT_SITE_SETTINGS.courierPhone,
            });
          }
        }
      } catch {
        // ignore
      }
    };

    const handleVisibilityOrFocus = () => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        fetchLatestFromBackend();
      }
    };

    window.addEventListener('storage', handleStorage);
    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    const interval = setInterval(() => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        fetchLatestFromBackend();
      }
    }, 10000);

    return () => {
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      clearInterval(interval);
    };
  }, [fetchLatestFromBackend]);

  const persistRestaurants = (updated: Restaurant[]) => {
    lastMutationAtRef.current = Date.now();
    setRestaurants(updated);
    localStorage.setItem(RESTAURANTS_STORAGE_KEY, JSON.stringify(updated));
  };

  const persistCoupons = (updated: Coupon[]) => {
    lastMutationAtRef.current = Date.now();
    setCoupons(updated);
    localStorage.setItem(COUPONS_STORAGE_KEY, JSON.stringify(updated));
  };

  const syncAdminDb = async (
    table: 'food_items' | 'coupons' | 'restaurants',
    action: 'insert' | 'update' | 'delete',
    id?: string,
    payload?: Record<string, unknown>
  ) => {
    if (!isSupabaseConfigured) return null;
    try {
      const res = await fetch('/api/admin/menu', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ table, action, id, payload }),
      });
      if (!res.ok) return null;
      const json = await res.json();
      return json.data ?? null;
    } catch {
      return null;
    }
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

    if (isSupabaseConfigured) {
      const { id: _localId, ...dbPayload } = newItem;
      syncAdminDb('food_items', 'insert', undefined, dbPayload).then((data) => {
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
    let resolvedUpdates: Partial<FoodItem> = { ...updates };
    const currentItem = restaurants.flatMap((r) => r.items || []).find((i) => i.id === id);

    // If re-enabling availability when stock_count was depleted to 0, restore unlimited stock so customer view updates
    if (
      resolvedUpdates.is_available === true &&
      resolvedUpdates.stock_count === undefined &&
      currentItem &&
      currentItem.stock_count !== undefined &&
      currentItem.stock_count !== null &&
      currentItem.stock_count <= 0
    ) {
      resolvedUpdates = { ...resolvedUpdates, stock_count: null };
    }

    const updated = restaurants.map((r) => ({
      ...r,
      items: (r.items || []).map((item) =>
        item.id === id ? { ...item, ...resolvedUpdates } : item
      ),
    }));
    persistRestaurants(updated);

    syncAdminDb('food_items', 'update', id, resolvedUpdates as Record<string, unknown>);
  };

  const deleteMenuItem = (id: string) => {
    const updated = restaurants.map((r) => ({
      ...r,
      items: (r.items || []).filter((item) => item.id !== id),
    }));
    persistRestaurants(updated);

    syncAdminDb('food_items', 'delete', id);
  };

  const decrementStock = (orderedItems: { food_item_id: string; quantity: number }[]) => {
    const qtyMap = new Map<string, number>();
    for (const oi of orderedItems) {
      qtyMap.set(oi.food_item_id, (qtyMap.get(oi.food_item_id) || 0) + oi.quantity);
    }

    const updated = restaurants.map((r) => ({
      ...r,
      items: (r.items || []).map((item) => {
        const dec = qtyMap.get(item.id);
        if (!dec || item.stock_count === undefined || item.stock_count === null) {
          return item;
        }
        const nextCount = Math.max(0, item.stock_count - dec);
        const nextAvailable = nextCount > 0 ? item.is_available : false;
        return { ...item, stock_count: nextCount, is_available: nextAvailable };
      }),
    }));

    persistRestaurants(updated);
  };

  const updateOutlet = (id: string, updates: Partial<Restaurant>) => {
    const updated = restaurants.map((r) => (r.id === id ? { ...r, ...updates } : r));
    persistRestaurants(updated);

    const { items: _items, ...dbUpdates } = updates;
    if (Object.keys(dbUpdates).length > 0) {
      syncAdminDb('restaurants', 'update', id, dbUpdates as Record<string, unknown>);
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

    if (isSupabaseConfigured) {
      const { id: _localId, items: _items, ...dbPayload } = newOutlet;
      syncAdminDb('restaurants', 'insert', undefined, dbPayload).then((data) => {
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

    syncAdminDb('restaurants', 'delete', id);
  };

  const persistSiteSettings = (updated: SiteSettings) => {
    lastMutationAtRef.current = Date.now();
    setSiteSettings(updated);
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(updated));
    if (isSupabaseConfigured) {
      fetch('/api/admin/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ settings: updated }),
      }).catch(() => {});
    }
  };

  const updateSiteSettings = (updates: Partial<SiteSettings>) => {
    const updated = { ...siteSettings, ...updates };
    persistSiteSettings(updated);
  };

  const addDeliveryLocation = (name: string, feePaise: number) => {
    const clean = name.trim();
    if (!clean) return;
    const exists = siteSettings.deliveryLocations.some(
      (loc) => loc.toLowerCase() === clean.toLowerCase()
    );
    const nextLocations = exists
      ? siteSettings.deliveryLocations
      : [...siteSettings.deliveryLocations, clean];
    const nextFees = {
      ...(siteSettings.locationFees || {}),
      [clean]: Math.max(0, feePaise),
    };
    persistSiteSettings({
      ...siteSettings,
      deliveryLocations: nextLocations,
      locationFees: nextFees,
    });
  };

  const updateDeliveryLocationFee = (name: string, feePaise: number) => {
    const nextFees = {
      ...(siteSettings.locationFees || {}),
      [name]: Math.max(0, feePaise),
    };
    persistSiteSettings({
      ...siteSettings,
      locationFees: nextFees,
    });
  };

  const removeDeliveryLocation = (name: string) => {
    const nextLocations = siteSettings.deliveryLocations.filter((loc) => loc !== name);
    const nextFees = { ...(siteSettings.locationFees || {}) };
    delete nextFees[name];
    persistSiteSettings({
      ...siteSettings,
      deliveryLocations: nextLocations,
      locationFees: nextFees,
    });
  };

  const getDeliveryFeeForLocation = (locationName?: string, fallbackFee = 0): number => {
    if (
      locationName &&
      siteSettings.locationFees &&
      typeof siteSettings.locationFees[locationName] === 'number'
    ) {
      return siteSettings.locationFees[locationName];
    }
    return fallbackFee;
  };

  const addCoupon = (couponData: Omit<Coupon, 'id'>) => {
    const created: Coupon = {
      ...couponData,
      id: `cp-${Date.now()}`,
    };
    persistCoupons([created, ...coupons]);

    if (isSupabaseConfigured) {
      syncAdminDb('coupons', 'insert', undefined, couponData as Record<string, unknown>).then((data) => {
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

    syncAdminDb('coupons', 'update', id, updates as Record<string, unknown>);
  };

  const deleteCoupon = (id: string) => {
    const updated = coupons.filter((c) => c.id !== id);
    persistCoupons(updated);

    syncAdminDb('coupons', 'delete', id);
  };

  const toggleCoupon = (id: string) => {
    const target = coupons.find((c) => c.id === id);
    const updated = coupons.map((c) =>
      c.id === id ? { ...c, is_active: !c.is_active } : c
    );
    persistCoupons(updated);

    if (target) {
      syncAdminDb('coupons', 'update', id, { is_active: !target.is_active });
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
        decrementStock,
        updateOutlet,
        addOutlet,
        deleteOutlet,
        updateSiteSettings,
        addDeliveryLocation,
        updateDeliveryLocationFee,
        removeDeliveryLocation,
        getDeliveryFeeForLocation,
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
