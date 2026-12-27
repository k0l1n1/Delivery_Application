'use client';

import { OrderAlerts } from '@/components/order/OrderAlerts';
import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import type { Order, OrderStatus } from '@/types/database';
import { useAuth } from './auth-context';

type Checkout = Omit<Order, 'id' | 'created_at' | 'updated_at' | 'order_number'>;
interface Feed {
  orders: Order[];
  outlets: string[];
  partner: { id: string; is_available: boolean } | null;
}
interface OrderContextType extends Feed {
  isLoaded: boolean;
  createOrder: (order: Checkout, options?: { couponCode?: string }) => Promise<Order>;
  getOrderById: (id: string) => Order | undefined;
  updateOrderStatus: (
    id: string,
    status: OrderStatus,
    code?: string,
    reason?: string,
  ) => Promise<boolean>;
  setAvailability: (available: boolean) => Promise<boolean>;
  cancelOrder: (id: string) => Promise<boolean>;
}
const empty: Feed = { orders: [], outlets: [], partner: null };
const OrderContext = createContext<OrderContextType | undefined>(undefined);

async function post(payload: object) {
  const response = await fetch('/api/orders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const json = await response.json();
  if (!response.ok) throw new Error(json.error || 'Could not save order.');
  return json;
}
export function OrderProvider({ children }: { children: React.ReactNode }) {
  const { user, isLoading } = useAuth();
  return (
    <OrderSession key={user?.id + ':' + user?.role} active={!!user && !isLoading}>
      {children}
    </OrderSession>
  );
}

function OrderSession({ children, active }: { children: React.ReactNode; active: boolean }) {
  const {user}=useAuth();
  const [feed, setFeed] = useState(empty);
  const [isLoaded, setLoaded] = useState(!active);
  const [failure, setFailure] = useState('');
  const [notice, setNotice] = useState('');
  const version = useRef(0);
  const sending = useRef(false);
  const refresh = useCallback(async () => {
    if (!active) return;
    const sequence = ++version.current;
    try {
      const response = await fetch('/api/orders', { cache: 'no-store' });
      const result = await response.json();
      if (sequence !== version.current) return;
      if (!response.ok || !Array.isArray(result.orders)) {
        if ([401, 403].includes(response.status)) setFeed(empty);
        throw new Error(result.error || 'Orders unavailable.');
      }
      setFeed(result);
      setFailure('');
    } catch (err) {
      if (sequence === version.current)
        setFailure(err instanceof Error ? err.message : 'Orders unavailable.');
    } finally {
      if (sequence === version.current) setLoaded(true);
    }
  }, [active]);
  useEffect(() => {
    try {
      localStorage.removeItem('millet_orders');
    } catch {}
    if (!active) return;
    void refresh();
    const update = () => {
      if (!document.hidden) void refresh();
    };
    const timer = setInterval(update, 8000);
    window.addEventListener('focus', update);
    document.addEventListener('visibilitychange', update);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', update);
      document.removeEventListener('visibilitychange', update);
    };
  }, [active, refresh]);

  async function createOrder(order: Checkout, options?: { couponCode?: string }) {
    if (sending.current) throw new Error('Order already in progress.');
    sending.current = true;
    try {
      // Keep the retry key across reloads. Ignore presentation fields and temporary line IDs.
      const items = order.items.map(({ food_item_id, quantity, selected_customizations }) => ({
        food_item_id,
        quantity,
        selected_customizations,
      }));
      const body = { ...order, items };
      const digest = await crypto.subtle.digest(
        'SHA-256',
        new TextEncoder().encode(JSON.stringify([body, options])),
      );
      const key = 'millet_request_' + Array.from(new Uint8Array(digest)).join('-');
      const requestId = sessionStorage.getItem(key) || crypto.randomUUID();
      sessionStorage.setItem(key, requestId);
      const json = await post({ action: 'create', requestId, order: body, ...options });
      const saved: Order = json.order;
      if (
        !saved?.id ||
        !saved.order_number ||
        !saved.items?.length ||
        saved.user_id !== order.user_id
      )
        throw new Error('Order not confirmed. Retry with the same bag.');
      version.current++;
      setFeed((prev) => ({
        ...prev,
        orders: [saved, ...prev.orders.filter((item) => item.id !== saved.id)],
      }));
      setLoaded(true);
      sessionStorage.removeItem(key);
      return saved;
    } finally {
      sending.current = false;
    }
  }

  async function mutate(payload: object) {
    try {
      const result = await post(payload);
      if (!result.updated) throw new Error('Change not confirmed.');
      setNotice('');
      return true;
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Change failed.');
      return false;
    } finally {
      await refresh();
    }
  }
  const updateOrderStatus: OrderContextType['updateOrderStatus'] = (
    orderId,
    status,
    code,
    reason,
  ) => mutate({ action: 'updateStatus', orderId, status, code, reason });
  return (
    <OrderContext.Provider
      value={{
        ...feed,
        isLoaded,
        createOrder,
        updateOrderStatus,
        getOrderById: (id) => feed.orders.find((o) => o.id === id || o.order_number === id),
        setAvailability: (available) => mutate({ action: 'availability', available }),
        cancelOrder: (id) => updateOrderStatus(id, 'cancelled'),
      }}
    >
      {isLoaded && user && !failure && <OrderAlerts role={user.role} orders={feed.orders} />}
      {(failure || notice) && (
        <div
          role="alert"
          className="fixed top-20 inset-x-4 mx-auto max-w-md z-[150] rounded-xl bg-red-950 p-4 text-white shadow-lg"
        >
          {notice || failure}
          <button
            className="ml-4 underline"
            onClick={() => {
              setNotice('');
              void refresh();
            }}
          >
            {notice ? 'Dismiss' : 'Retry'}
          </button>
        </div>
      )}
      {children}
    </OrderContext.Provider>
  );
}
export function useOrders() {
  const context = useContext(OrderContext);
  if (!context) throw new Error('Missing OrderProvider');
  return context;
}
