'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useOrders } from '@/lib/store/order-store';
import { useAuth } from '@/lib/store/auth-context';
import { getOrderStages, isPickupOrder } from '@/lib/utils';
import { Order } from '@/types/database';
import {
  Bike,
  Check,
  ChefHat,
  ChevronRight,
  Clock,
  PackageCheck,
  Store,
} from 'lucide-react';

const RECENT_DELIVERY_WINDOW_MS = 24 * 60 * 60 * 1000;

function isRecentlyDelivered(order: Order): boolean {
  const ts = new Date(order.delivered_at || order.updated_at || order.created_at).getTime();
  if (!Number.isFinite(ts)) return true;
  return Date.now() - ts <= RECENT_DELIVERY_WINDOW_MS;
}

export default function ActiveOrderMiniTracker() {
  const pathname = usePathname();
  const { orders, isLoaded } = useOrders();
  const { user } = useAuth();
  const [acknowledgedIds, setAcknowledgedIds] = useState<string[]>([]);

  const ackKey = user?.id ? `millet_ack_delivered_orders_${user.id}` : null;

  useEffect(() => {
    if (!ackKey) {
      setAcknowledgedIds([]);
      return;
    }
    const loadAck = () => {
      try {
        const raw = localStorage.getItem(ackKey);
        const parsed = raw ? (JSON.parse(raw) as string[]) : [];
        setAcknowledgedIds(Array.isArray(parsed) ? parsed : []);
      } catch {
        setAcknowledgedIds([]);
      }
    };
    loadAck();
    window.addEventListener('storage', loadAck);
    return () => window.removeEventListener('storage', loadAck);
  }, [ackKey]);

  if (!isLoaded || !user || orders.length === 0) {
    return null;
  }

  const userOrders = orders.filter((o) => o.user_id === user.id && o.status !== 'cancelled');

  // Show active in-progress orders first, or delivered orders that the user hasn't pressed yet
  const inProgressOrders = userOrders.filter((o) => o.status !== 'delivered');
  const unacknowledgedDelivered = userOrders.filter(
    (o) =>
      o.status === 'delivered' &&
      !acknowledgedIds.includes(o.id) &&
      isRecentlyDelivered(o)
  );

  const visibleOrders = inProgressOrders.length > 0 ? inProgressOrders : unacknowledgedDelivered;

  if (visibleOrders.length === 0) {
    return null;
  }

  const activeOrder = visibleOrders[0];
  const isDelivered = activeOrder.status === 'delivered';

  // Hide when already viewing this order's tracking page or on staff/auth portals
  const isOnOrderTrackingPage =
    pathname === `/orders/${activeOrder.order_number}` ||
    pathname === `/orders/${activeOrder.id}`;
  const isStaffOrAuthPage =
    pathname?.startsWith('/admin') ||
    pathname?.startsWith('/restaurant/dashboard') ||
    pathname?.startsWith('/delivery/dashboard') ||
    pathname?.startsWith('/auth/');

  if (isOnOrderTrackingPage || isStaffOrAuthPage) {
    return null;
  }

  const isPickup = isPickupOrder(activeOrder);
  const stages = getOrderStages(isPickup, activeOrder.restaurant_name);
  const effectiveStatus =
    isPickup && activeOrder.status === 'out_for_delivery'
      ? 'ready'
      : activeOrder.status;
  const rawIdx = stages.findIndex((s) => s.key === effectiveStatus);
  const currentStageIndex = rawIdx >= 0 ? rawIdx : 0;
  const currentStage = stages[currentStageIndex];
  const progressPercent = isDelivered
    ? 100
    : Math.min(92, Math.max(16, Math.round(((currentStageIndex + 1) / stages.length) * 100)));

  const totalItemsCount = (activeOrder.items || []).reduce(
    (sum, item) => sum + (item.quantity || 1),
    0
  );

  const handlePress = () => {
    if (!isDelivered || !ackKey) return;
    const idsToDismiss = unacknowledgedDelivered.map((o) => o.id);
    const nextAck = Array.from(new Set([...acknowledgedIds, ...idsToDismiss]));
    setAcknowledgedIds(nextAck);
    try {
      localStorage.setItem(ackKey, JSON.stringify(nextAck));
    } catch {
      // ignore
    }
  };

  const renderStageIcon = () => {
    if (isDelivered) {
      return <Check className="w-4 h-4 stroke-[2.5]" />;
    }
    if (effectiveStatus === 'out_for_delivery') {
      return <Bike className="w-4 h-4" />;
    }
    if (effectiveStatus === 'ready') {
      return isPickup ? <Store className="w-4 h-4" /> : <PackageCheck className="w-4 h-4" />;
    }
    if (effectiveStatus === 'confirmed' || effectiveStatus === 'preparing') {
      return <ChefHat className="w-4 h-4" />;
    }
    return <Clock className="w-4 h-4" />;
  };

  return (
    <div
      style={{
        paddingBottom:
          'max(env(safe-area-inset-bottom, 0px), var(--safe-area-inset-bottom, 0px))',
      }}
      className="fixed bottom-3 left-3 right-3 sm:left-auto sm:right-6 sm:bottom-5 sm:w-[368px] z-40 pointer-events-none"
    >
      <Link
        href={`/orders/${activeOrder.order_number}`}
        onClick={handlePress}
        aria-label={`Order ${activeOrder.order_number}: ${currentStage?.label || activeOrder.status}. Open order details.`}
        className="pointer-events-auto block rounded-2xl bg-white/95 backdrop-blur-md text-[#1A1714] border border-[#E8E2D5] shadow-[0_14px_34px_-10px_rgba(26,23,20,0.16)] px-3.5 py-3 hover:border-[#D5CCB8] hover:shadow-[0_18px_38px_-10px_rgba(26,23,20,0.2)] active:scale-[0.99] transition-all group"
      >
        <div className="flex items-center gap-3">
          {/* Clean Status Icon */}
          <div
            className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 transition-colors ${
              isDelivered
                ? 'bg-emerald-50 border border-emerald-200 text-emerald-700'
                : 'bg-[#FAF8F3] border border-[#E8E2D5] text-[#1A1714]'
            }`}
          >
            {renderStageIcon()}
          </div>

          {/* Primary Status & Clean Summary */}
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <p className="text-[13px] sm:text-sm font-bold text-[#1A1714] truncate">
                {currentStage?.label || 'Preparing your order'}
              </p>
              {!isDelivered && (
                <span className="shrink-0 text-[11px] font-medium text-[#5E5850]">
                  · {isPickup ? '8–12m' : '8–14m'}
                </span>
              )}
            </div>

            <p className="text-xs text-[#5E5850] truncate mt-0.5">
              {isDelivered
                ? `Order #${activeOrder.order_number} · Tap to view & dismiss`
                : `Order #${activeOrder.order_number} · ${totalItemsCount} ${totalItemsCount === 1 ? 'item' : 'items'}${
                    visibleOrders.length > 1 ? ` · +${visibleOrders.length - 1} more` : ''
                  }`}
            </p>
          </div>

          {/* Minimal Chevron Indicator */}
          <div
            className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition-colors ${
              isDelivered
                ? 'bg-emerald-600 text-white group-hover:bg-emerald-700'
                : 'bg-[#F5C443] text-[#1A1714] group-hover:bg-[#EAB32E]'
            }`}
          >
            <ChevronRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
          </div>
        </div>

        {/* Smooth Progress Track */}
        <div
          className="mt-2.5 h-1 w-full rounded-full bg-[#F2EFE7] overflow-hidden"
          aria-hidden="true"
        >
          <div
            className={`h-full rounded-full transition-all duration-500 ${
              isDelivered ? 'bg-emerald-600' : 'bg-[#1A1714]'
            }`}
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </Link>
    </div>
  );
}
