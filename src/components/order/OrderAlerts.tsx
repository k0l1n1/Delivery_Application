'use client';

import { useEffect, useRef, useState } from 'react';
import type { Order, UserRole } from '@/types/database';
import { getOrderStages, isPickupOrder } from '@/lib/utils';

export function OrderAlerts({ orders, role }: { orders: Order[]; role: UserRole }) {
  const previous = useRef<Map<string, string> | null>(null);
  const [message, setMessage] = useState('');
  useEffect(() => {
    const last = previous.current;
    previous.current = new Map(orders.map((o) => [o.id, o.status]));
    if (!last) return;
    const changes = orders.filter((o) => {
      if (role === 'customer') return last.has(o.id) && last.get(o.id) !== o.status;
      const stage = role === 'delivery_partner' ? 'ready' : 'placed';
      return o.status === stage && last.get(o.id) !== stage;
    });
    if (!changes.length) return;
    const order = changes[0];
    const stage = getOrderStages(isPickupOrder(order), order.restaurant_name).find(
      (s) => s.key === order.status,
    );
    const title =
      role === 'customer'
        ? (stage?.label ?? 'Order cancelled')
        : role === 'delivery_partner'
          ? 'Ready for delivery'
          : 'New kitchen ticket';
    setMessage(
      changes.length === 1 ? title + ' · ' + order.order_number : changes.length + ' order updates',
    );
  }, [orders, role]);
  useEffect(() => {
    if (!message) return;
    const timeout = setTimeout(() => setMessage(''), 10000);
    return () => clearTimeout(timeout);
  }, [message]);
  return (
    <div role="status" aria-live="polite" aria-atomic="true">
      {message && (
        <div className="fixed top-20 inset-x-4 z-[140] mx-auto max-w-sm bg-[#1A1714] text-white shadow-lg rounded-xl p-4 text-sm flex justify-between items-center gap-3">
          {message}
          <button className="underline text-[#F5C443]" onClick={() => setMessage('')}>
            Dismiss
          </button>
        </div>
      )}
    </div>
  );
}
