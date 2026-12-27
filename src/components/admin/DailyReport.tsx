'use client';

import { useState, useEffect } from 'react';
import type { Order, Restaurant } from '@/types/database';
import { formatCurrency } from '@/lib/utils';

const date = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

type Row = Pick<
  Order,
  | 'order_number'
  | 'restaurant_id'
  | 'created_at'
  | 'status'
  | 'subtotal_amount'
  | 'tax_amount'
  | 'delivery_fee'
  | 'discount_amount'
  | 'total_amount'
> & { pickup: boolean; items: { food_name: string; quantity: number }[] };

function exportRows(rows: Row[], day: string) {
  const lines = [
    'Order,Placed (UTC),Type,Status,Subtotal INR,Delivery INR,Tax INR,Discount INR,Total INR',
  ];
  for (const order of rows) {
    lines.push(
      [
        order.order_number.replace(/[^A-Za-z0-9-]/g, ''),
        new Date(order.created_at).toISOString(),
        order.pickup ? 'Pickup' : 'Delivery',
        order.status,
        ...[
          order.subtotal_amount,
          order.delivery_fee,
          order.tax_amount,
          order.discount_amount,
          order.total_amount,
        ].map((n) => (n / 100).toFixed(2)),
      ].join(','),
    );
  }
  const url = URL.createObjectURL(
    new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8' }),
  );
  const link = document.createElement('a');
  link.href = url;
  link.download = 'millet-orders-' + day + '.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function DailyReport({ outlets }: { outlets: Restaurant[] }) {
  const [day, setDay] = useState(() => date.format(new Date()));
  const [outlet, setOutlet] = useState('');
  const [report, setReport] = useState<{ day: string; orders: Row[]; error?: string }>();
  const [version, refresh] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    if (!day) return;
    fetch('/api/admin/report?day=' + day, { signal: controller.signal, cache: 'no-store' })
      .then(async (response) => {
        if (!response.ok) throw new Error();
        const result = await response.json();
        if (!controller.signal.aborted) setReport({ day, orders: result.orders });
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setReport({ day, orders: [], error: 'Report unavailable. Please refresh.' });
      });
    return () => controller.abort();
  }, [day, version]);
  const current = report?.day === day ? report : undefined;
  const rows = current?.orders.filter((o) => !outlet || o.restaurant_id === outlet) ?? [];
  const completed = rows.filter((o) => o.status === 'delivered');
  const cancelled = rows.filter((o) => o.status === 'cancelled').length;
  const value = completed.reduce((sum, o) => sum + o.total_amount, 0);
  const dishes = new Map<string, number>();
  for (const o of completed)
    for (const item of o.items)
      dishes.set(item.food_name, (dishes.get(item.food_name) || 0) + item.quantity);
  const popular = [...dishes].sort((a, b) => b[1] - a[1]).slice(0, 3);
  const low = outlets
    .filter((r) => !outlet || r.id === outlet)
    .flatMap((r) =>
      (r.items ?? [])
        .filter((i) => i.stock_count != null && i.stock_count <= 5)
        .map((i) => r.name + ' · ' + i.name + ' (' + i.stock_count + ')'),
    );
  return (
    <section className="rounded-2xl bg-white border border-[#E8E2D5] p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="font-bold">Daily report</h3>
        <button
          className="text-sm underline"
          onClick={() => {
            setReport(undefined);
            refresh((v) => v + 1);
          }}
        >
          Refresh
        </button>
        <button
          disabled={!rows.length}
          className="rounded-full bg-black text-white text-xs px-4 py-2 disabled:opacity-40"
          onClick={() => exportRows(rows, day)}
        >
          Export CSV
        </button>
      </div>
      <div className="flex gap-3 flex-wrap text-sm">
        <input
          type="date"
          aria-label="Order date in India"
          value={day}
          onChange={(e) => setDay(e.target.value)}
          className="rounded-xl p-2 border"
        />
        <select
          aria-label="Report outlet"
          value={outlet}
          onChange={(e) => setOutlet(e.target.value)}
          className="max-w-full border rounded-xl p-2"
        >
          <option value="">All outlets</option>
          {outlets.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </select>
      </div>
      <p className="text-xs text-noir-600">
        Based on orders placed on this date (IST). Values include tax and delivery.
      </p>
      {!current || current.error ? (
        <p role="status">{day ? (current?.error ?? 'Loading report…') : 'Choose a date'}</p>
      ) : (
        <>
          <dl aria-live="polite" className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {Object.entries({
              Completed: completed.length,
              Cancelled: cancelled,
              'Order value': formatCurrency(value),
              'Average completed': completed.length
                ? formatCurrency(Math.round(value / completed.length))
                : '—',
            }).map(([label, n]) => (
              <div key={label}>
                <dt className="text-xs">{label}</dt>
                <dd className="font-bold">{n}</dd>
              </div>
            ))}
          </dl>
          {!!popular.length && (
            <p className="text-sm">
              Top dishes · {popular.map(([name, n]) => name + ' × ' + n).join(' · ')}
            </p>
          )}
        </>
      )}
      {!!low.length && (
        <details className="text-sm">
          <summary className="cursor-pointer font-semibold">Low stock now ({low.length})</summary>
          <ul>
            {low.map((item, i) => (
              <li key={i}>{item}</li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
