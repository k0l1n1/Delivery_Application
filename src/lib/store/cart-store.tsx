'use client';

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useMemo,
  useRef,
  useCallback,
} from 'react';
import { CartItem, CartItemOption, FoodItem, Coupon } from '@/types/database';
import { couponAvailable } from '@/lib/utils';
import { useMenu } from '@/lib/store/menu-store';
import { useAuth } from '@/lib/store/auth-context';
import { isSupabaseConfigured } from '@/lib/supabase/client';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function getCartSignature(restId: string | null, cartItems: CartItem[]): string {
  return `${restId || ''}::${cartItems
    .map((it) => `${it.id}:${it.quantity}:${it.unit_price}:${it.name}`)
    .join('|')}`;
}

interface CartContextType {
  items: CartItem[];
  restaurantId: string | null;
  restaurantName: string | null;
  restaurantDeliveryFee: number;
  appliedCoupon: Coupon | null;
  subtotal: number; // in paise
  deliveryFee: number; // in paise
  taxAmount: number; // in paise (5% GST)
  discountAmount: number; // in paise
  totalAmount: number; // in paise
  itemCount: number;
  isLoaded: boolean;
  addItem: (
    item: FoodItem,
    restaurant: { id: string; name: string; delivery_fee: number },
    customizations?: CartItemOption[],
    quantity?: number
  ) => boolean;
  removeItem: (cartItemId: string) => void;
  updateQuantity: (cartItemId: string, newQuantity: number) => void;
  clearCart: () => void;
  applyCoupon: (code: string) => { success: boolean; message: string };
  removeCoupon: () => void;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const { restaurants, coupons } = useMenu();
  const { user, isLoading: authLoading } = useAuth();
  const [items, setItems] = useState<CartItem[]>([]);
  const [restaurantId, setRestaurantId] = useState<string | null>(null);
  const [restaurantName, setRestaurantName] = useState<string | null>(null);
  const [restaurantDeliveryFee, setRestaurantDeliveryFee] = useState<number>(1000);
  const [appliedCoupon, setAppliedCoupon] = useState<Coupon | null>(null);
  const [isLoaded, setIsLoaded] = useState<boolean>(false);

  const itemsRef = useRef<CartItem[]>([]);
  itemsRef.current = items;
  const restaurantIdRef = useRef<string | null>(null);
  restaurantIdRef.current = restaurantId;
  const restaurantsRef = useRef(restaurants);
  restaurantsRef.current = restaurants;

  const localCartOwnerRef = useRef<string | null>(null);
  const syncedUserIdRef = useRef<string | null>(null);
  const lastLocalMutationAtRef = useRef<number>(0);
  const pushInFlightCountRef = useRef<number>(0);
  const pendingOwner = useRef<string|null>(null);
  const pushQueueRef = useRef<Promise<void>>(Promise.resolve());

  const canSyncUserCart = Boolean(
    isSupabaseConfigured && user?.id && UUID_REGEX.test(user.id) && user.role !== 'admin'
  );

  // Restore cart from localStorage on mount
  useEffect(() => {
    try {
      const savedCart = localStorage.getItem('noir_cart');
      if (savedCart) {
        const parsed = JSON.parse(savedCart);
        const safeItems = Array.isArray(parsed?.items)
          ? parsed.items.map((it: CartItem) => ({
              ...it,
              selected_customizations: Array.isArray(it?.selected_customizations)
                ? it.selected_customizations
                : [],
            }))
          : [];
        localCartOwnerRef.current =
          typeof parsed?.userId === 'string' ? parsed.userId : null;
        itemsRef.current = safeItems;
        restaurantIdRef.current = parsed?.restaurantId || null;
        setItems(safeItems);
        setRestaurantId(parsed?.restaurantId || null);
        setRestaurantName(parsed?.restaurantName || null);
        setRestaurantDeliveryFee(
          typeof parsed?.restaurantDeliveryFee === 'number' ? parsed.restaurantDeliveryFee : 1000
        );
        setAppliedCoupon(parsed?.appliedCoupon || null);
      }
    } catch {
      // ignore
    } finally {
      setIsLoaded(true);
    }
  }, []);

  // Keep cart outlet info, prices, and stock caps synced with live Admin changes
  useEffect(() => {
    if (!restaurants || restaurants.length === 0) return;

    if (restaurantId) {
      const liveRest = restaurants.find((r) => r.id === restaurantId);
      if (liveRest) {
        if (liveRest.name !== restaurantName) {
          setRestaurantName(liveRest.name);
        }
        const liveFee = liveRest.delivery_fee ?? 0;
        if (liveFee !== restaurantDeliveryFee) {
          setRestaurantDeliveryFee(liveFee);
        }
      }
    }

    const liveItemsMap = new Map<string, FoodItem>();
    restaurants.forEach((r) => (r.items || []).forEach((it) => liveItemsMap.set(it.id, it)));
    if (liveItemsMap.size === 0 || items.length === 0) return;

    let changed = false;
    const syncedItems = items.map((cartItem) => {
      const liveItem = liveItemsMap.get(cartItem.food_item_id);
      if (!liveItem) return cartItem;

      const optionsTotal = (cartItem.selected_customizations || []).reduce(
        (acc, opt) => acc + (opt.price_in_paise || 0),
        0
      );
      const nextUnitPrice = liveItem.price + optionsTotal;
      const nextMaxStock = liveItem.stock_count ?? null;
      const nextTotalPrice = nextUnitPrice * cartItem.quantity;

      if (
        cartItem.name !== liveItem.name ||
        cartItem.image_url !== liveItem.image_url ||
        cartItem.base_price !== liveItem.price ||
        cartItem.unit_price !== nextUnitPrice ||
        cartItem.total_price !== nextTotalPrice ||
        cartItem.max_stock !== nextMaxStock
      ) {
        changed = true;
        return {
          ...cartItem,
          name: liveItem.name,
          image_url: liveItem.image_url,
          base_price: liveItem.price,
          unit_price: nextUnitPrice,
          max_stock: nextMaxStock,
          total_price: nextTotalPrice,
        };
      }
      return cartItem;
    });

    if (changed) {
      itemsRef.current = syncedItems;
      setItems(syncedItems);
    }
  }, [restaurants, restaurantId, restaurantName, restaurantDeliveryFee, items]);

  // Keep applied coupon synced with Admin coupon edits / toggles / deletions
  useEffect(() => {
    if (!appliedCoupon) return;
    const liveCoupon = coupons.find((c) => c.id === appliedCoupon.id || c.code === appliedCoupon.code);
    if (coupons.length > 0 && (!liveCoupon || !liveCoupon.is_active)) {
      setAppliedCoupon(null);
    } else if (
      liveCoupon &&
      (liveCoupon.discount_value !== appliedCoupon.discount_value ||
        liveCoupon.discount_type !== appliedCoupon.discount_type ||
        liveCoupon.min_order_amount !== appliedCoupon.min_order_amount ||
        liveCoupon.description !== appliedCoupon.description)
    ) {
      setAppliedCoupon(liveCoupon);
    }
  }, [coupons, appliedCoupon]);

  const pushCartToServer = useCallback(
    (nextItems: CartItem[], nextRestaurantId: string | null) => {
      if (!canSyncUserCart) return;

      pushInFlightCountRef.current += 1;
      pushQueueRef.current = pushQueueRef.current
        .then(async () => {
          try {
            const response = await fetch('/api/cart', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                restaurantId: nextRestaurantId,
                items: nextItems,
              }),
            });
            if (!response.ok) throw new Error('Bag sync failed');
            pendingOwner.current = null;
          } catch {
            pendingOwner.current = user?.id ?? null;
          }
        })
        .finally(() => {
          pushInFlightCountRef.current = Math.max(0, pushInFlightCountRef.current - 1);
        });
    },
    [canSyncUserCart,user?.id]
  );

  const pullCartFromServer = useCallback(
    async (isInitialForUser: boolean) => {
      if (!canSyncUserCart || !user?.id) return;
      if (pendingOwner.current === user.id && !pushInFlightCountRef.current) {
        pushCartToServer(itemsRef.current, restaurantIdRef.current);
        return;
      }
      const requestStartedAt = Date.now();
      try {
        const res = await fetch('/api/cart', { cache: 'no-store' });
        if (!res.ok) return;
        const json = await res.json();

        // Discard stale responses if user interacted locally or a push is pending
        if (
          lastLocalMutationAtRef.current > requestStartedAt ||
          pushInFlightCountRef.current > 0
        ) {
          return;
        }

        const remoteCart = json?.cart;
        if (!remoteCart || !Array.isArray(remoteCart.items) || remoteCart.items.length === 0) {
          if (isInitialForUser) {
            const owner = localCartOwnerRef.current;
            const hasLocalItems = itemsRef.current.length > 0;
            if (hasLocalItems && (owner === null || owner === user.id)) {
              localCartOwnerRef.current = user.id;
              pushCartToServer(itemsRef.current, restaurantIdRef.current);
            } else if (hasLocalItems) {
              itemsRef.current = [];
              restaurantIdRef.current = null;
              localCartOwnerRef.current = user.id;
              setItems([]);
              setRestaurantId(null);
              setRestaurantName(null);
              setAppliedCoupon(null);
            } else {
              localCartOwnerRef.current = user.id;
            }
          } else if (itemsRef.current.length > 0) {
            // Cleared on another device
            itemsRef.current = [];
            restaurantIdRef.current = null;
            setItems([]);
            setRestaurantId(null);
            setRestaurantName(null);
            setAppliedCoupon(null);
          }
          return;
        }

        const currentRestaurants = restaurantsRef.current || [];
        const rest = currentRestaurants.find((r) => r.id === remoteCart.restaurant_id);
        const liveItemsMap = new Map<string, FoodItem>();
        currentRestaurants.forEach((r) => (r.items || []).forEach((it) => liveItemsMap.set(it.id, it)));

        const mappedItems: CartItem[] = remoteCart.items.map(
          (row: {
            food_item_id: string;
            quantity: number;
            selected_customizations?: CartItemOption[];
            item_price: number;
          }) => {
            const customizations: CartItemOption[] = Array.isArray(row.selected_customizations)
              ? row.selected_customizations
              : [];
            const customKey = customizations.map((c) => c.option_id).sort().join('-');
            const liveItem = liveItemsMap.get(row.food_item_id);
            const optionsTotal = customizations.reduce(
              (acc, opt) => acc + (opt.price_in_paise || 0),
              0
            );
            const basePrice = liveItem
              ? liveItem.price
              : Math.max(0, (row.item_price || 0) - optionsTotal);
            const unitPrice = liveItem ? liveItem.price + optionsTotal : row.item_price || 0;

            return {
              id: `${row.food_item_id}-${customKey || 'standard'}`,
              food_item_id: row.food_item_id,
              restaurant_id: remoteCart.restaurant_id || '',
              restaurant_name: rest?.name || '',
              name: liveItem?.name || 'Menu Item',
              image_url: liveItem?.image_url || '',
              is_veg: liveItem?.is_veg ?? true,
              base_price: basePrice,
              unit_price: unitPrice,
              quantity: row.quantity,
              max_stock: liveItem?.stock_count ?? null,
              selected_customizations: customizations,
              total_price: unitPrice * row.quantity,
            };
          }
        );

        localCartOwnerRef.current = user.id;
        const nextRestId = remoteCart.restaurant_id || null;
        if (
          getCartSignature(restaurantIdRef.current, itemsRef.current) !==
          getCartSignature(nextRestId, mappedItems)
        ) {
          itemsRef.current = mappedItems;
          restaurantIdRef.current = nextRestId;
          setItems(mappedItems);
          setRestaurantId(nextRestId);
          if (rest) {
            setRestaurantName(rest.name);
            setRestaurantDeliveryFee(rest.delivery_fee ?? 0);
          }
        }
      } catch {
        // Ignore transient network errors; never wipe local cart
      }
    },
    [canSyncUserCart, user?.id, pushCartToServer]
  );

  // Sync cart on auth change, window focus, cross-tab storage, and short poll
  useEffect(() => {
    if (!isLoaded || authLoading) return;

    if (!user?.id) {
      if (syncedUserIdRef.current !== null) {
        syncedUserIdRef.current = null;
        localCartOwnerRef.current = null;
        itemsRef.current = [];
        restaurantIdRef.current = null;
        setItems([]);
        setRestaurantId(null);
        setRestaurantName(null);
        setAppliedCoupon(null);
      }
      return;
    }

    if (!canSyncUserCart) return;

    const isNewUserSession = syncedUserIdRef.current !== user.id;
    if (isNewUserSession) {
      if (localCartOwnerRef.current && localCartOwnerRef.current !== user.id) {
        itemsRef.current = [];
        restaurantIdRef.current = null;
        setItems([]);
        setRestaurantId(null);
        setRestaurantName(null);
        setAppliedCoupon(null);
      }
      syncedUserIdRef.current = user.id;
      pullCartFromServer(true);
    }

    const handleVisibilityOrFocus = () => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        pullCartFromServer(false);
      }
    };

    const handleStorage = (e: StorageEvent) => {
      if (e.key === 'noir_cart' && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue);
          if (Array.isArray(parsed?.items)) {
            itemsRef.current = parsed.items;
            restaurantIdRef.current = parsed.restaurantId || null;
            setItems(parsed.items);
            setRestaurantId(parsed.restaurantId || null);
            setRestaurantName(parsed.restaurantName || null);
            setRestaurantDeliveryFee(
              typeof parsed.restaurantDeliveryFee === 'number'
                ? parsed.restaurantDeliveryFee
                : 1000
            );
            setAppliedCoupon(parsed.appliedCoupon || null);
          }
        } catch {
          // ignore
        }
      }
    };

    window.addEventListener('focus', handleVisibilityOrFocus);
    window.addEventListener('storage', handleStorage);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    const interval = setInterval(() => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        pullCartFromServer(false);
      }
    }, 4000);

    return () => {
      window.removeEventListener('focus', handleVisibilityOrFocus);
      window.removeEventListener('storage', handleStorage);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      clearInterval(interval);
    };
  }, [isLoaded, authLoading, user?.id, canSyncUserCart, pullCartFromServer]);

  // Persist cart to localStorage
  useEffect(() => {
    if (!isLoaded) return;
    try {
      const ownerToSave = user?.id || localCartOwnerRef.current;
      localStorage.setItem(
        'noir_cart',
        JSON.stringify({
          userId: ownerToSave,
          items,
          restaurantId,
          restaurantName,
          restaurantDeliveryFee,
          appliedCoupon,
        })
      );
    } catch {
      // ignore
    }
  }, [isLoaded, user?.id, items, restaurantId, restaurantName, restaurantDeliveryFee, appliedCoupon]);

  const addItem = (
    item: FoodItem,
    restaurant: { id: string; name: string; delivery_fee: number },
    customizations: CartItemOption[] = [],
    quantity = 1
  ): boolean => {
    const currentItems = itemsRef.current;
    const currentRestaurantId = restaurantIdRef.current;

    let baseItems = currentItems;
    if (currentRestaurantId && currentRestaurantId !== restaurant.id && currentItems.length > 0) {
      const confirmed = window.confirm(
        `Your cart contains gourmet items from "${restaurantName}". Would you like to clear your current cart and start a fresh order from "${restaurant.name}"?`
      );
      if (!confirmed) return false;
      baseItems = [];
    }

    if (!item.is_available || quantity < 1 || quantity > 50) return false;
    const optionsTotal = customizations.reduce((acc, opt) => acc + opt.price_in_paise, 0);
    const unitPrice = item.price + optionsTotal;
    const customKey = customizations.map((c) => c.option_id).sort().join('-');
    const cartItemId = `${item.id}-${customKey || 'standard'}`;

    const existing = baseItems.find((i) => i.id === cartItemId);
    const maxStock =
      item.stock_count !== undefined && item.stock_count !== null ? item.stock_count : Infinity;

    let nextItems: CartItem[];
    if (existing) {
      const nextQty = Math.min(50, maxStock, existing.quantity + quantity);
      nextItems = baseItems.map((i) =>
        i.id === cartItemId
          ? {
              ...i,
              quantity: nextQty,
              max_stock: item.stock_count ?? null,
              total_price: nextQty * i.unit_price,
            }
          : i
      );
    } else {
      const nextQty = Math.min(maxStock, quantity);
      if (nextQty <= 0) return false;
      const newItem: CartItem = {
        id: cartItemId,
        food_item_id: item.id,
        restaurant_id: restaurant.id,
        restaurant_name: restaurant.name,
        name: item.name,
        image_url: item.image_url,
        is_veg: item.is_veg,
        base_price: item.price,
        unit_price: unitPrice,
        quantity: nextQty,
        max_stock: item.stock_count ?? null,
        selected_customizations: customizations,
        total_price: unitPrice * nextQty,
      };
      nextItems = [...baseItems, newItem];
    }

    lastLocalMutationAtRef.current = Date.now();
    if (user?.id) localCartOwnerRef.current = user.id;
    itemsRef.current = nextItems;
    restaurantIdRef.current = restaurant.id;

    setRestaurantId(restaurant.id);
    setRestaurantName(restaurant.name);
    setRestaurantDeliveryFee(restaurant.delivery_fee ?? 0);
    setItems(nextItems);

    pushCartToServer(nextItems, restaurant.id);
    return true;
  };

  const removeItem = (cartItemId: string) => {
    const filtered = itemsRef.current.filter((i) => i.id !== cartItemId);
    const nextRestId = filtered.length === 0 ? null : restaurantIdRef.current;

    lastLocalMutationAtRef.current = Date.now();
    itemsRef.current = filtered;
    restaurantIdRef.current = nextRestId;

    setItems(filtered);
    if (filtered.length === 0) {
      setRestaurantId(null);
      setRestaurantName(null);
      setAppliedCoupon(null);
    }

    pushCartToServer(filtered, nextRestId);
  };

  const updateQuantity = (cartItemId: string, newQuantity: number) => {
    if (newQuantity <= 0) {
      removeItem(cartItemId);
      return;
    }

    const nextItems = itemsRef.current.map((item) => {
      if (item.id !== cartItemId) return item;
      const maxAllowed =
        item.max_stock !== undefined && item.max_stock !== null ? item.max_stock : Infinity;
      const clampedQty = Math.min(50, maxAllowed, newQuantity);
      return {
        ...item,
        quantity: clampedQty,
        total_price: item.unit_price * clampedQty,
      };
    });

    lastLocalMutationAtRef.current = Date.now();
    itemsRef.current = nextItems;
    setItems(nextItems);

    pushCartToServer(nextItems, restaurantIdRef.current);
  };

  const clearCart = () => {
    lastLocalMutationAtRef.current = Date.now();
    itemsRef.current = [];
    restaurantIdRef.current = null;
    setItems([]);
    setRestaurantId(null);
    setRestaurantName(null);
    setAppliedCoupon(null);

    pushCartToServer([], null);
  };

  const subtotal = useMemo(() => {
    return items.reduce((acc, item) => acc + item.total_price, 0);
  }, [items]);

  const deliveryFee = useMemo(() => {
    if (items.length === 0) return 0;
    if (subtotal >= 150000) return 0;
    return restaurantDeliveryFee;
  }, [items.length, subtotal, restaurantDeliveryFee]);

  const taxAmount = useMemo(() => {
    return Math.round(subtotal * 0.05);
  }, [subtotal]);

  const discountAmount = useMemo(() => {
    if (!appliedCoupon || items.length === 0) return 0;

    if (subtotal < appliedCoupon.min_order_amount) {
      return 0;
    }

    if (appliedCoupon.discount_type === 'percentage') {
      const discount = Math.round((subtotal * appliedCoupon.discount_value) / 100);
      if (appliedCoupon.max_discount_amount) {
        return Math.min(discount, appliedCoupon.max_discount_amount);
      }
      return discount;
    } else {
      return appliedCoupon.discount_value;
    }
  }, [appliedCoupon, subtotal, items.length]);

  const totalAmount = useMemo(() => {
    if (items.length === 0) return 0;
    return Math.max(0, subtotal + deliveryFee + taxAmount - discountAmount);
  }, [items.length, subtotal, deliveryFee, taxAmount, discountAmount]);

  const itemCount = useMemo(() => {
    return items.reduce((acc, item) => acc + item.quantity, 0);
  }, [items]);

  const applyCoupon = (code: string) => {
    const formatted = code.trim().toUpperCase();
    const coupon = coupons.find(c => c.code === formatted && couponAvailable(c));

    if (!coupon) {
      return { success: false, message: 'Invalid or expired promotional code.' };
    }

    if (subtotal < coupon.min_order_amount) {
      return {
        success: false,
        message: `Order must be at least ₹${coupon.min_order_amount / 100} to use this coupon.`,
      };
    }

    setAppliedCoupon(coupon);
    return { success: true, message: `Coupon "${coupon.code}" applied successfully!` };
  };

  const removeCoupon = () => {
    setAppliedCoupon(null);
  };

  return (
    <CartContext.Provider
      value={{
        items,
        restaurantId,
        restaurantName,
        restaurantDeliveryFee,
        appliedCoupon,
        subtotal,
        deliveryFee,
        taxAmount,
        discountAmount,
        totalAmount,
        itemCount,
        isLoaded,
        addItem,
        removeItem,
        updateQuantity,
        clearCart,
        applyCoupon,
        removeCoupon,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error('useCart must be used within a CartProvider');
  }
  return context;
}
