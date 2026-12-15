'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useOrders } from '@/lib/store/order-store';
import { useAuth } from '@/lib/store/auth-context';
import { getOrderStages, isPickupOrder } from '@/lib/utils';
import { ArrowRight, Bike, ChefHat, CheckCircle2, PackageCheck, Store } from 'lucide-react';

export default function ActiveOrderMiniTracker() {
  const pathname = usePathname();
  const { orders, isLoaded } = useOrders();
  const { user } = useAuth();

  if (!isLoaded || !user || orders.length === 0) {
    return null;
  }

  // Only show orders belonging to the signed-in user that have not reached the customer yet
  const activeOrders = orders.filter(
    (o) =>
      o.user_id === user.id &&
      o.status !== 'delivered' &&
      o.status !== 'cancelled'
  );

  if (activeOrders.length === 0) {
    return null;
  }

  const activeOrder = activeOrders[0];

  // Hide when already viewing this order's main tracking page or on staff/auth screens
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

  const totalItemsCount = (activeOrder.items || []).reduce(
    (sum, item) => sum + (item.quantity || 1),
    0
  );
  const firstDishName = activeOrder.items?.[0]?.food_name || activeOrder.restaurant_name;

  const renderStageIcon = () => {
    if (effectiveStatus === 'out_for_delivery') {
      return <Bike className="w-4 h-4 text-[#1A1714]" />;
    }
    if (effectiveStatus === 'ready') {
      return isPickup ? (
        <Store className="w-4 h-4 text-[#1A1714]" />
      ) : (
        <PackageCheck className="w-4 h-4 text-[#1A1714]" />
      );
    }
    if (effectiveStatus === 'confirmed' || effectiveStatus === 'preparing') {
      return <ChefHat className="w-4 h-4 text-[#1A1714]" />;
    }
    return <CheckCircle2 className="w-4 h-4 text-[#1A1714]" />;
  };

  return (
    <div className="fixed bottom-3 left-3 right-3 sm:left-auto sm:right-6 sm:bottom-5 sm:w-[390px] z-40 pointer-events-none">
      <Link
        href={`/orders/${activeOrder.order_number}`}
        aria-label={`Track live order ${activeOrder.order_number}: ${currentStage?.label || activeOrder.status}`}
        className="pointer-events-auto block rounded-2xl bg-[#1A1714] text-white border border-[#2E2923] shadow-2xl p-3.5 hover:bg-[#24201C] active:scale-[0.99] transition-all group"
      >
        <div className="flex items-center gap-3">
          {/* Status Icon */}
          <div className="w-10 h-10 rounded-xl bg-[#F5C443] flex items-center justify-center shrink-0 relative">
            {renderStageIcon()}
            <span className="absolute -top-1 -right-1 flex h-2.5 w-2.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500 border border-[#1A1714]" />
            </span>
          </div>

          {/* Center Status & Summary */}
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#F5C443]">
                #{activeOrder.order_number}
              </span>
              {activeOrders.length > 1 && (
                <span className="font-mono text-[10px] px-1.5 py-0.5 rounded-full bg-white/10 text-white/90">
                  +{activeOrders.length - 1} active
                </span>
              )}
              <span className="text-[10px] font-mono text-white/70 truncate">
                {isPickup ? '• Pickup' : '• Delivery'}
              </span>
            </div>

            <p className="text-xs sm:text-sm font-bold text-white truncate mt-0.5">
              {currentStage?.label || 'Preparing Order'}
            </p>

            <p className="text-[11px] text-white/75 truncate">
              {totalItemsCount > 0
                ? `${totalItemsCount} ${totalItemsCount === 1 ? 'item' : 'items'} • ${firstDishName}`
                : activeOrder.restaurant_name}
            </p>
          </div>

          {/* Track CTA */}
          <div className="shrink-0 inline-flex items-center gap-1 px-3 py-2 rounded-full bg-white/10 group-hover:bg-[#F5C443] text-white group-hover:text-[#1A1714] text-xs font-semibold transition-colors">
            <span>Track</span>
            <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
          </div>
        </div>

        {/* Mini Segmented Progress Bar */}
        <div className="mt-2.5 flex items-center gap-1" aria-hidden="true">
          {stages.map((stage, idx) => {
            const done = idx <= currentStageIndex;
            return (
              <span
                key={stage.key}
                className={`h-1 flex-1 rounded-full transition-colors ${
                  done ? 'bg-[#F5C443]' : 'bg-white/15'
                }`}
              />
            );
          })}
        </div>
      </Link>
    </div>
  );
}
