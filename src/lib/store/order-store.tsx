'use client';

import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { Order, OrderStatus } from '@/types/database';

interface OrderContextType {
  orders: Order[];
  isLoaded: boolean;
  createOrder: (orderData: Omit<Order, 'id' | 'created_at' | 'updated_at'>) => Order;
  getOrderById: (orderId: string) => Order | undefined;
  updateOrderStatus: (orderId: string, newStatus: OrderStatus) => void;
  cancelOrder: (orderId: string) => void;
}

const OrderContext = createContext<OrderContextType | undefined>(undefined);

export function OrderProvider({ children }: { children: React.ReactNode }) {
  const [orders, setOrders] = useState<Order[]>([]);
  const [isLoaded, setIsLoaded] = useState<boolean>(false);
  const lastMutationAtRef = useRef<number>(0);

  const fetchLatestOrders = useCallback(() => {
    const startedAt = Date.now();
    fetch('/api/orders', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (lastMutationAtRef.current > startedAt) return;
        if (json && Array.isArray(json.orders) && json.orders.length > 0) {
          setOrders(json.orders);
          try {
            localStorage.setItem('millet_orders', JSON.stringify(json.orders));
          } catch {
            // ignore
          }
        }
      })
      .catch(() => {});
  }, []);

  // Load orders from localStorage & hydrate from Supabase + stay synced across tabs/devices
  useEffect(() => {
    try {
      const savedOrders = localStorage.getItem('millet_orders');
      if (savedOrders) {
        setOrders(JSON.parse(savedOrders));
      }
    } catch {
      // ignore
    } finally {
      setIsLoaded(true);
    }

    fetchLatestOrders();

    const handleStorage = (e: StorageEvent) => {
      if (e.key === 'millet_orders' && e.newValue) {
        try {
          setOrders(JSON.parse(e.newValue));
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
  }, [fetchLatestOrders]);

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

  const createOrder = (orderData: Omit<Order, 'id' | 'created_at' | 'updated_at'>): Order => {
    const newOrder: Order = {
      ...orderData,
      id: `order-${Date.now()}`,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    const updated = [newOrder, ...orders];
    saveOrders(updated);

    fetch('/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'create', order: newOrder }),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (json?.order) {
          setOrders((prev) => {
            const synced = prev.map((o) =>
              o.order_number === newOrder.order_number ? { ...o, ...json.order } : o
            );
            localStorage.setItem('millet_orders', JSON.stringify(synced));
            return synced;
          });
        }
      })
      .catch(() => {});

    return newOrder;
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
