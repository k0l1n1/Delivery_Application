'use client';

import React, { createContext, useContext, useState, useEffect, useMemo } from 'react';
import { CartItem, CartItemOption, FoodItem, Coupon } from '@/types/database';
import { MOCK_COUPONS } from '@/lib/data/mock-data';
import { useMenu } from '@/lib/store/menu-store';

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
  const [items, setItems] = useState<CartItem[]>([]);
  const [restaurantId, setRestaurantId] = useState<string | null>(null);
  const [restaurantName, setRestaurantName] = useState<string | null>(null);
  const [restaurantDeliveryFee, setRestaurantDeliveryFee] = useState<number>(1000);
  const [appliedCoupon, setAppliedCoupon] = useState<Coupon | null>(null);
  const [isLoaded, setIsLoaded] = useState<boolean>(false);

  // Restore cart on mount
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

  // Persist cart
  useEffect(() => {
    if (!isLoaded) return;
    try {
      localStorage.setItem(
        'noir_cart',
        JSON.stringify({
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
  }, [items, restaurantId, restaurantName, restaurantDeliveryFee, appliedCoupon]);

  const addItem = (
    item: FoodItem,
    restaurant: { id: string; name: string; delivery_fee: number },
    customizations: CartItemOption[] = [],
    quantity = 1
  ): boolean => {
    // Check if item is from a different restaurant
    if (restaurantId && restaurantId !== restaurant.id && items.length > 0) {
      const confirmed = window.confirm(
        `Your cart contains gourmet items from "${restaurantName}". Would you like to clear your current cart and start a fresh order from "${restaurant.name}"?`
      );
      if (!confirmed) return false;
      setItems([]);
    }

    setRestaurantId(restaurant.id);
    setRestaurantName(restaurant.name);
    setRestaurantDeliveryFee(restaurant.delivery_fee ?? 0);

    // Calculate item unit price with customizations
    const optionsTotal = customizations.reduce((acc, opt) => acc + opt.price_in_paise, 0);
    const unitPrice = item.price + optionsTotal;

    // Generate unique ID based on food ID + sorted customization choices
    const customKey = customizations.map((c) => c.option_id).sort().join('-');
    const cartItemId = `${item.id}-${customKey || 'standard'}`;

    setItems((prev) => {
      const existing = prev.find((i) => i.id === cartItemId);
      const maxStock =
        item.stock_count !== undefined && item.stock_count !== null ? item.stock_count : Infinity;
      if (existing) {
        const nextQty = Math.min(maxStock, existing.quantity + quantity);
        return prev.map((i) =>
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
        if (nextQty <= 0) return prev;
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
        return [...prev, newItem];
      }
    });

    return true;
  };

  const removeItem = (cartItemId: string) => {
    setItems((prev) => {
      const filtered = prev.filter((i) => i.id !== cartItemId);
      if (filtered.length === 0) {
        setRestaurantId(null);
        setRestaurantName(null);
        setAppliedCoupon(null);
      }
      return filtered;
    });
  };

  const updateQuantity = (cartItemId: string, newQuantity: number) => {
    if (newQuantity <= 0) {
      removeItem(cartItemId);
      return;
    }

    setItems((prev) =>
      prev.map((item) => {
        if (item.id !== cartItemId) return item;
        const maxAllowed =
          item.max_stock !== undefined && item.max_stock !== null ? item.max_stock : Infinity;
        const clampedQty = Math.min(maxAllowed, newQuantity);
        return {
          ...item,
          quantity: clampedQty,
          total_price: item.unit_price * clampedQty,
        };
      })
    );
  };

  const clearCart = () => {
    setItems([]);
    setRestaurantId(null);
    setRestaurantName(null);
    setAppliedCoupon(null);
  };

  const subtotal = useMemo(() => {
    return items.reduce((acc, item) => acc + item.total_price, 0);
  }, [items]);

  const deliveryFee = useMemo(() => {
    if (items.length === 0) return 0;
    // Waive delivery fee if subtotal exceeds ₹1,500
    if (subtotal >= 150000) return 0;
    return restaurantDeliveryFee;
  }, [items.length, subtotal, restaurantDeliveryFee]);

  const taxAmount = useMemo(() => {
    // 5% GST standard for restaurants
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
    let availableCoupons = coupons.length > 0 ? coupons : MOCK_COUPONS;
    if (coupons.length === 0) {
      try {
        const saved = localStorage.getItem('millet_menu_coupons');
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed)) availableCoupons = parsed;
        }
      } catch {
        // Fallback to MOCK_COUPONS
      }
    }

    const coupon = availableCoupons.find((c) => c.code === formatted && c.is_active);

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
