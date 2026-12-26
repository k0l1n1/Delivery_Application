'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/store/auth-context';
import { useOrders } from '@/lib/store/order-store';
import { useMenu } from '@/lib/store/menu-store';
import { formatCurrency, formatDate, isPickupOrder, updateUrlParams } from '@/lib/utils';
import {
  readSessionState,
  usePreserveScroll,
  writeSessionState,
} from '@/lib/hooks/use-preserve-scroll';
import {
  Bike,
  CheckCircle,
  Package,
  Loader2,
  Phone,
} from 'lucide-react';

export default function DeliveryDashboard() {
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const { orders, updateOrderStatus, partner, setAvailability } = useOrders();
  const { siteSettings } = useMenu();
  const courierPhone = siteSettings.courierPhone || '9447258432';

  const isAvailable = partner?.is_available ?? false;
  const [codes,setCodes] = useState<Record<string,string>>({});
  const [activeTab, setActiveTabState] = useState<'deliveries' | 'earnings'>('deliveries');

  const setActiveTab = (tab: 'deliveries' | 'earnings') => {
    setActiveTabState(tab);
    updateUrlParams({ tab: tab === 'deliveries' ? null : tab });
    writeSessionState('millet_delivery_state', { activeTab: tab, isAvailable });
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const saved = readSessionState<{
      activeTab?: 'deliveries' | 'earnings';
      isAvailable?: boolean;
    }>('millet_delivery_state', {});
    const syncFromUrl = (isInitial = false) => {
      const urlTab = new URLSearchParams(window.location.search).get('tab');
      if (urlTab === 'deliveries' || urlTab === 'earnings') {
        setActiveTabState(urlTab);
      } else if (isInitial && (saved.activeTab === 'deliveries' || saved.activeTab === 'earnings')) {
        setActiveTabState(saved.activeTab);
        updateUrlParams({ tab: saved.activeTab === 'deliveries' ? null : saved.activeTab });
      } else {
        setActiveTabState('deliveries');
      }
    };
    syncFromUrl(true);
    const onPop = () => syncFromUrl(false);
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const canAccessDelivery = user?.role === 'delivery_partner';

  useEffect(() => {
    if (!isLoading && !canAccessDelivery) {
      if (user) {
        router.replace('/');
      } else {
        const current =
          typeof window !== 'undefined'
            ? window.location.pathname + window.location.search
            : '/delivery/dashboard';
        router.replace(`/auth/login?redirect=${encodeURIComponent(current)}`);
      }
    }
  }, [isLoading, canAccessDelivery, user, router]);

  usePreserveScroll(!isLoading && canAccessDelivery);

  if (isLoading || !canAccessDelivery) {
    return (
      <div className="max-w-xl mx-auto py-24 px-4 text-center space-y-4">
        <Loader2 className="w-6 h-6 animate-spin mx-auto text-noir-400" />
      </div>
    );
  }

  // Orders that need courier action (exclude restaurant self-pickup orders)
  const availableOrders = orders.filter(
    (o) => !isPickupOrder(o) && (o.status === 'ready' || o.status === 'out_for_delivery')
  );
  const completedOrders = orders.filter((o) => !isPickupOrder(o) && o.status === 'delivered');

  const totalEarnings = completedOrders.reduce((sum,o) => sum + (o.courier_fee ?? 0), 0);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      {/* Top Header */}
      <div className="bg-white rounded-3xl border border-noir-200 p-6 sm:p-8 shadow-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-6">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-full bg-black text-white flex items-center justify-center font-mono">
            <Bike className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-extrabold text-black">
                {user?.full_name || 'Delivery Partner'}
              </h1>
              <span className="text-[10px] font-mono uppercase bg-noir-100 text-black px-2 py-0.5 rounded-full border border-noir-300">
                Courier On-Duty
              </span>
            </div>
            <p className="text-xs text-noir-500 font-mono flex flex-wrap items-center gap-x-2 gap-y-1">
              <span>Campus Delivery Operations</span>
              <span>•</span>
              <span className="inline-flex items-center gap-1 text-[#1A1714] font-semibold">
                <Phone className="w-3 h-3" />
                <span>{courierPhone}</span>
              </span>
            </p>
          </div>
        </div>

        {/* Availability Switch */}
        <div className="flex items-center gap-3 bg-noir-50 border border-noir-300 p-2.5 rounded-2xl self-start sm:self-auto">
          <span className="text-xs font-mono uppercase font-bold text-black">
            {isAvailable ? 'Courier Active' : 'Off-Duty'}
          </span>
          <button
            onClick={() => setAvailability(!isAvailable)}
            className={`w-12 h-6 rounded-full transition-colors relative p-0.5 ${
              isAvailable ? 'bg-black' : 'bg-noir-300'
            }`}
          >
            <div
              className={`w-5 h-5 rounded-full bg-white transition-transform ${
                isAvailable ? 'translate-x-6' : 'translate-x-0'
              }`}
            />
          </button>
        </div>
      </div>

      {/* KPI Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-noir-200 shadow-subtle space-y-1">
          <p className="text-xs font-mono uppercase text-noir-500">Payout Earned</p>
          <p className="text-2xl font-bold font-mono text-black">{formatCurrency(totalEarnings)}</p>
          <p className="text-[11px] text-emerald-600 font-mono">Calculated from deliveries</p>
        </div>
        <div className="bg-white p-5 rounded-2xl border border-noir-200 shadow-subtle space-y-1">
          <p className="text-xs font-mono uppercase text-noir-500">Deliveries Completed</p>
          <p className="text-2xl font-bold font-mono text-black">{completedOrders.length}</p>
          <p className="text-[11px] text-noir-500 font-mono">Total drop-offs</p>
        </div>
        <div className="bg-white p-5 rounded-2xl border border-noir-200 shadow-subtle space-y-1">
          <p className="text-xs font-mono uppercase text-noir-500">Active Queue</p>
          <p className="text-2xl font-bold font-mono text-black">{availableOrders.length}</p>
          <p className="text-[11px] text-emerald-600 font-mono">Awaiting courier action</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-noir-200 pb-3 overflow-x-auto scrollbar-none">
        <button
          onClick={() => setActiveTab('deliveries')}
          className={`shrink-0 whitespace-nowrap px-4 py-2 rounded-full text-xs font-semibold transition-colors ${
            activeTab === 'deliveries' ? 'bg-black text-white' : 'text-noir-600 hover:bg-noir-100'
          }`}
        >
          Active Deliveries ({availableOrders.length})
        </button>
        <button
          onClick={() => setActiveTab('earnings')}
          className={`shrink-0 whitespace-nowrap px-4 py-2 rounded-full text-xs font-semibold transition-colors ${
            activeTab === 'earnings' ? 'bg-black text-white' : 'text-noir-600 hover:bg-noir-100'
          }`}
        >
          Payout Records ({completedOrders.length})
        </button>
      </div>

      {/* Tab Panels */}
      {activeTab === 'deliveries' && (
        <div className="space-y-4">
          {availableOrders.length > 0 ? (
            availableOrders.map((order) => (
              <div
                key={order.id}
                className="bg-white rounded-3xl border border-noir-200 p-4 sm:p-6 shadow-subtle space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-noir-100">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-sm text-black">#{order.order_number}</span>
                    <span className="text-[10px] font-mono uppercase bg-noir-100 px-2.5 py-0.5 rounded-full border border-noir-300">
                      {order.status === 'ready' ? 'Ready for Pickup' : 'In Transit'}
                    </span>
                  </div>
                  <span className="font-mono text-xs font-bold text-black">
                    Payout: ₹15.00
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  {/* Pickup */}
                  <div className="space-y-1 bg-noir-50 p-4 rounded-2xl border border-noir-200">
                    <span className="font-mono uppercase text-[10px] text-noir-500">
                      Step 1: Pick Up Location
                    </span>
                    <p className="font-bold text-black">{order.restaurant_name}</p>
                    <p className="text-noir-600">{order.restaurant_address}</p>
                  </div>

                  {/* Drop-off */}
                  <div className="space-y-1 bg-noir-50 p-4 rounded-2xl border border-noir-200">
                    <span className="font-mono uppercase text-[10px] text-noir-500">
                      Step 2: Drop-off Destination
                    </span>
                    <p className="font-bold text-black text-sm">
                      {[order.delivery_address.room_number, order.delivery_address.floor]
                        .filter(Boolean)
                        .join(' • ') || order.delivery_address.building_name}
                    </p>
                    <p className="font-semibold text-black">{order.delivery_address.building_name}</p>
                    <p className="text-noir-500 font-mono">
                      {order.status === 'ready' ? 'Claim to see recipient details' : order.customer_name}
                    </p>
                    {order.customer_phone && (
                      <p className="text-noir-600 font-mono">
                        Phone: <a className="underline" href={`tel:${order.customer_phone}`}>{order.customer_phone}</a>
                        {order.alternate_phone ? ` • Alt: ${order.alternate_phone}` : ''}
                      </p>
                    )}
                    {order.special_instructions && (
                      <p className="text-[11px] text-noir-600 italic mt-1">
                        &ldquo;{order.special_instructions}&rdquo;
                      </p>
                    )}
                  </div>
                </div>

                {/* Status action buttons */}
                <div className="flex items-center gap-3 pt-2">
                  {order.status === 'ready' && (
                    <button
                      onClick={() => updateOrderStatus(order.id, 'out_for_delivery')}
                      className="flex-1 py-3 rounded-full bg-black text-white hover:bg-noir-800 text-xs font-semibold tracking-wide transition-colors flex items-center justify-center gap-2"
                    >
                      <Package className="w-4 h-4" />
                      <span>Claim and start delivery</span>
                    </button>
                  )}

                  {order.status === 'out_for_delivery' && (
                    <form className="flex flex-wrap gap-3 w-full" onSubmit={async e=>{
                      e.preventDefault();
                      if(await updateOrderStatus(order.id,'delivered',codes[order.id])){
                        setCodes(old=>({...old,[order.id]:''}));
                      }
                    }}>
                    <input aria-label="Customer handover code" inputMode="numeric" pattern="[0-9]{6}" required
                      className="border rounded-lg px-3 py-2 w-40" placeholder="6-digit code" maxLength={6}
                      value={codes[order.id]||''} onChange={e=>setCodes({...codes,[order.id]:e.target.value})}/>
                    <button type="submit"
                      className="flex-1 py-3 rounded-full bg-emerald-600 text-white hover:bg-emerald-700 text-xs font-semibold tracking-wide transition-colors flex items-center justify-center gap-2"
                    >
                      <CheckCircle className="w-4 h-4" />
                      <span>Confirm handover</span>
                    </button></form>
                  )}
                </div>
              </div>
            ))
          ) : (
            <div className="py-16 text-center bg-noir-50 rounded-3xl border border-noir-200 space-y-2">
              <p className="font-bold text-black">No active deliveries</p>
              <p className="text-xs text-noir-500">
                Wait near Central Hub kitchen; incoming orders will notify you immediately.
              </p>
            </div>
          )}
        </div>
      )}

      {activeTab === 'earnings' && (
        <div className="space-y-4">
          <div className="bg-white rounded-3xl border border-noir-200 divide-y divide-noir-100 overflow-hidden shadow-subtle">
            {completedOrders.map((o) => (
              <div key={o.id} className="p-4 flex items-center justify-between text-xs">
                <div>
                  <span className="font-mono font-bold text-black">#{o.order_number}</span>
                  <p className="text-noir-500">
                    Delivered to{' '}
                    {[o.delivery_address.room_number, o.delivery_address.building_name]
                      .filter(Boolean)
                      .join(', ')}
                  </p>
                </div>
                <div className="text-right">
                  <span className="font-mono font-bold text-emerald-600">+{formatCurrency(o.courier_fee ?? 0)}</span>
                  <p className="text-[10px] text-noir-400 font-mono">{formatDate(o.delivered_at || o.created_at)}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
