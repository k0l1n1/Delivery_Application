'use client';

import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { Order, OrderStatus } from '@/types/database';
import { useAuth } from '@/lib/store/auth-context';

interface OrderContextType {
  orders: Order[];
  isLoaded: boolean;
  createOrder: (
    orderData: Omit<Order, 'id' | 'created_at' | 'updated_at'>,
    options?: { couponCode?: string }
  ) => Promise<Order>;
  getOrderById: (orderId: string) => Order | undefined;
  updateOrderStatus: (orderId: string, newStatus: OrderStatus) => void;
  cancelOrder: (orderId: string) => void;
}

const OrderContext = createContext<OrderContextType | undefined>(undefined);

export function OrderProvider({ children }: { children: React.ReactNode }) {
  const { user, isLoading: authLoading } = useAuth();
  const [orders, setOrders] = useState<Order[]>([]);
  const [isLoaded, setIsLoaded] = useState<boolean>(false);
  const lastMutationAtRef = useRef<number>(0);

  const fetchLatestOrders = useCallback(() => {
    if (!user) return;
    const startedAt = Date.now();
    fetch('/api/orders', { cache: 'no-store' })
      .then(async (res) => {
        if (res.status === 401 || res.status === 403) {
          return { unauthorized: true, orders: [] as Order[] };
        }
        if (!res.ok) return null;
        return res.json();
      })
      .then((json) => {
        if (!json) return;
        if (lastMutationAtRef.current > startedAt) return;
        if (json.unauthorized) {
          setOrders([]);
          try {
            localStorage.removeItem('millet_orders');
          } catch {}
          return;
        }
        if (Array.isArray(json.orders)) {
          setOrders(json.orders);
          try {
            localStorage.setItem('millet_orders', JSON.stringify(json.orders));
          } catch {
            // ignore
          }
        }
      })
      .catch(() => {});
  }, [user]);

  // Load orders only for authenticated user & keep synced across tabs/devices
  useEffect(() => {
    if (authLoading) return;

    if (!user) {
      setOrders([]);
      try {
        localStorage.removeItem('millet_orders');
      } catch {}
      setIsLoaded(true);
      return;
    }

    try {
      const savedOrders = localStorage.getItem('millet_orders');
      if (savedOrders) {
        const parsedRaw = JSON.parse(savedOrders);
        const parsed = Array.isArray(parsedRaw) ? (parsedRaw as Order[]) : [];
        const scoped =
          user.role === 'customer'
            ? parsed.filter((o) => o && o.user_id === user.id)
            : parsed.filter(Boolean);
        setOrders(scoped);
      } else {
        setOrders([]);
      }
    } catch {
      setOrders([]);
    } finally {
      setIsLoaded(true);
    }

    fetchLatestOrders();

    const handleStorage = (e: StorageEvent) => {
      if (e.key === 'millet_orders' && e.newValue) {
        try {
          const parsedRaw = JSON.parse(e.newValue);
          const parsed = Array.isArray(parsedRaw) ? (parsedRaw as Order[]) : [];
          const scoped =
            user.role === 'customer'
              ? parsed.filter((o) => o && o.user_id === user.id)
              : parsed.filter(Boolean);
          setOrders(scoped);
        } catch {
          // ignore
        }
      }
    };

    const handleVisibilityOrFocus = () => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        fetchLatestOrders();
      }
    };

    window.addEventListener('storage', handleStorage);
    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    const interval = setInterval(() => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        fetchLatestOrders();
      }
    }, 8000);

    return () => {
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      clearInterval(interval);
    };
  }, [authLoading, user, fetchLatestOrders]);

  // Save orders to localStorage
  const saveOrders = (updated: Order[]) => {
    lastMutationAtRef.current = Date.now();
    setOrders(updated);
    try {
      localStorage.setItem('millet_orders', JSON.stringify(updated));
    } catch {
      // ignore
    }
  };

  const createOrder = async (
    orderData: Omit<Order, 'id' | 'created_at' | 'updated_at'>,
    options?: { couponCode?: string }
  ): Promise<Order> => {
    const newOrder: Order = {
      ...orderData,
      id: `order-${Date.now()}`,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    const res = await fetch('/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'create',
        order: newOrder,
        couponCode: options?.couponCode,
      }),
    });

    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(json?.error || 'Could not place order.');
    }

    const finalOrder: Order = json?.order ? { ...newOrder, ...json.order } : newOrder;
    saveOrders([finalOrder, ...orders]);
    return finalOrder;
  };

  const getOrderById = (orderId: string): Order | undefined => {
    return orders.find((o) => o.id === orderId || o.order_number === orderId);
  };

  const updateOrderStatus = (orderId: string, newStatus: OrderStatus) => {
    const updated = orders.map((o) => {
      if (o.id === orderId || o.order_number === orderId) {
        return {
          ...o,
          status: newStatus,
          updated_at: new Date().toISOString(),
          delivered_at: newStatus === 'delivered' ? new Date().toISOString() : o.delivered_at,
        };
      }
      return o;
    });
    saveOrders(updated);

    fetch('/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'updateStatus', orderId, status: newStatus }),
    }).catch(() => {});
  };

  const cancelOrder = (orderId: string) => {
    updateOrderStatus(orderId, 'cancelled');
  };

  return (
    <OrderContext.Provider
      value={{
        orders,
        isLoaded,
        createOrder,
        getOrderById,
        updateOrderStatus,
        cancelOrder,
      }}
    >
      {children}
    </OrderContext.Provider>
  );
}

export function useOrders() {
  const context = useContext(OrderContext);
  if (!context) {
    throw new Error('useOrders must be used within an OrderProvider');
  }
  return context;
}
