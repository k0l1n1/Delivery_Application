'use client';

import React, { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { useOrders } from '@/lib/store/order-store';
import { useAuth } from '@/lib/store/auth-context';
import { useMenu } from '@/lib/store/menu-store';
import { formatCurrency, formatDate, getOrderStages, isPickupOrder } from '@/lib/utils';
import { usePreserveScroll } from '@/lib/hooks/use-preserve-scroll';
import { OrderStatus } from '@/types/database';
import {
  Check,
  Building2,
  Bike,
  Store,
  Play,
  RotateCcw,
  ChevronLeft,
  Clock,
  Phone,
  ChefHat,
  PackageCheck,
} from 'lucide-react';

export default function OrderTrackingPage() {
  const params = useParams();
  const orderId = params?.id as string;
  const { getOrderById, updateOrderStatus, isLoaded: ordersLoaded } = useOrders();
  const { user, role, isLoading: authLoading } = useAuth();
  const { siteSettings } = useMenu();
  const courierPhone = siteSettings.courierPhone || '9447258432';

  const [order, setOrder] = useState(() => getOrderById(orderId));

  usePreserveScroll(!!order);

  useEffect(() => {
    const found = getOrderById(orderId);
    setOrder(found);
  }, [orderId, getOrderById]);

  if (!order) {
    if (authLoading || !ordersLoaded) {
      return (
        <div className="max-w-xl mx-auto py-24 px-4 text-center space-y-3">
          <p className="text-sm text-noir-500 animate-pulse">Loading your order...</p>
        </div>
      );
    }
    if (!user) {
      return (
        <div className="max-w-xl mx-auto py-24 px-4 text-center space-y-4">
          <h2 className="text-xl font-bold text-[#1A1714]">Sign in to view this order</h2>
          <p className="text-sm text-noir-500">
            Please sign in with the account that placed Order #{orderId}.
          </p>
          <Link
            href={`/auth/login?redirect=${encodeURIComponent(`/orders/${orderId}`)}`}
            className="inline-block px-6 py-2.5 rounded-full bg-[#F5C443] text-[#1A1714] text-xs font-semibold"
          >
            Sign In to Track Order
          </Link>
        </div>
      );
    }
    return (
      <div className="max-w-xl mx-auto py-24 px-4 text-center space-y-4">
        <h2 className="text-xl font-bold text-[#1A1714]">Order not found</h2>
        <p className="text-sm text-noir-500">
          We couldn&apos;t find Order #{orderId} in your account.
        </p>
        <Link
          href="/"
          className="inline-block px-6 py-2.5 rounded-full bg-[#F5C443] text-[#1A1714] text-xs font-semibold"
        >
          Back to Menu
        </Link>
      </div>
    );
  }

  const isPickup = isPickupOrder(order);
  const stages = getOrderStages(isPickup, order.restaurant_name);

  const rawStageIndex = stages.findIndex((s) => s.key === order.status);
  const currentStageIndex =
    rawStageIndex !== -1
      ? rawStageIndex
      : isPickup && order.status === 'out_for_delivery'
        ? stages.findIndex((s) => s.key === 'ready')
        : -1;

  const isDelivered = order.status === 'delivered';
  const isCancelled = order.status === 'cancelled';

  const handleAdvanceStage = () => {
    if (currentStageIndex >= 0 && currentStageIndex < stages.length - 1) {
      const nextStage = stages[currentStageIndex + 1].key;
      updateOrderStatus(order.id, nextStage);
      setOrder((prev) => (prev ? { ...prev, status: nextStage } : prev));
    }
  };

  const handleResetStage = () => {
    updateOrderStatus(order.id, 'placed');
    setOrder((prev) => (prev ? { ...prev, status: 'placed' } : prev));
  };

  const currentStage = stages[currentStageIndex];

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10 space-y-6">
      {/* Subtle Top Breadcrumb */}
      <div className="flex items-center justify-between gap-3">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5E5850] hover:text-[#1A1714] transition-colors"
        >
          <ChevronLeft className="w-4 h-4" />
          <span>Back to Menu</span>
        </Link>
        <Link
          href="/profile"
          className="text-xs font-semibold text-[#5E5850] hover:text-[#1A1714] transition-colors"
        >
          All Orders
        </Link>
      </div>

      {/* Order Summary Header */}
      <div className="bg-white border border-[#E8E2D5] rounded-2xl sm:rounded-3xl p-5 sm:p-7 shadow-subtle flex flex-col md:flex-row md:items-center justify-between gap-5">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold ${
                isCancelled
                  ? 'bg-rose-50 text-rose-700 border border-rose-200'
                  : isDelivered
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : 'bg-[#FAF8F3] text-[#1A1714] border border-[#E8E2D5]'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  isCancelled
                    ? 'bg-rose-500'
                    : isDelivered
                      ? 'bg-emerald-500'
                      : 'bg-emerald-500 animate-pulse'
                }`}
              />
              {isCancelled
                ? 'Order Cancelled'
                : isDelivered
                  ? isPickup
                    ? 'Picked Up'
                    : 'Delivered'
                  : currentStage?.label || 'In Progress'}
            </span>
            <span className="text-xs font-medium text-[#5E5850]">
              {isPickup ? 'Counter Pickup' : 'Campus Delivery'}
            </span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#1A1714]">
            Order #{order.order_number}
          </h1>

          <p className="text-xs sm:text-sm text-[#5E5850]">
            Placed {formatDate(order.created_at)} from{' '}
            <span className="font-semibold text-[#1A1714]">{order.restaurant_name}</span>
          </p>
        </div>

        {/* Right Side: ETA Card (Customers) or Stage Controls (Staff/Admin) */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <div className="bg-[#FAF8F3] border border-[#E8E2D5] rounded-2xl px-4 py-3 flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#F5C443] text-[#1A1714] flex items-center justify-center shrink-0">
              <Clock className="w-4 h-4" />
            </div>
            <div>
              <p className="text-[11px] font-medium text-[#5E5850]">
                {isDelivered
                  ? isPickup
                    ? 'Status'
                    : 'Completed'
                  : isPickup
                    ? 'Estimated Ready'
                    : 'Estimated Arrival'}
              </p>
              <p className="text-sm sm:text-base font-bold text-[#1A1714]">
                {isCancelled
                  ? 'Cancelled'
                  : isDelivered
                    ? isPickup
                      ? 'Collected'
                      : 'Delivered'
                    : isPickup
                      ? '8–12 mins'
                      : '8–14 mins'}
              </p>
            </div>
          </div>

          {role !== 'customer' && (
            <div className="flex flex-wrap items-center gap-2 bg-[#FAF8F3] p-2 rounded-2xl border border-[#E8E2D5]">
              <select
                aria-label="Update order stage"
                value={isPickup && order.status === 'out_for_delivery' ? 'ready' : order.status}
                onChange={(e) => {
                  const nextStage = e.target.value as OrderStatus;
                  updateOrderStatus(order.id, nextStage);
                  setOrder((prev) => (prev ? { ...prev, status: nextStage } : prev));
                }}
                className="px-2.5 py-1.5 rounded-xl border border-[#E8E2D5] bg-white text-xs font-medium text-[#1A1714]"
              >
                {stages.map((s) => (
                  <option key={s.key} value={s.key}>
                    {s.label}
                  </option>
                ))}
              </select>
              <button
                onClick={handleAdvanceStage}
                disabled={isDelivered}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F5C443] text-[#1A1714] hover:bg-[#EAB32E] disabled:opacity-40 text-xs font-semibold transition-colors"
              >
                <Play className="w-3 h-3 fill-current" />
                <span>Advance</span>
              </button>
              <button
                onClick={handleResetStage}
                title="Reset to placed status"
                aria-label="Reset order stage"
                className="p-1.5 rounded-xl hover:bg-[#E8E2D5] text-[#5E5850] transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Progress Steps + Route / Pickup Card */}
        <div className="lg:col-span-7 space-y-6">
          {/* Clean Step-by-Step Progress */}
          <div className="bg-white rounded-2xl sm:rounded-3xl border border-[#E8E2D5] p-5 sm:p-6 shadow-subtle space-y-5">
            <div className="flex items-center justify-between gap-2 pb-4 border-b border-[#F2EFE7]">
              <h2 className="text-base font-bold text-[#1A1714]">Order Progress</h2>
              <span className="text-xs font-medium text-[#5E5850]">
                Step {Math.max(1, currentStageIndex + 1)} of {stages.length}
              </span>
            </div>

            <div className="space-y-0">
              {stages.map((stage, idx) => {
                const isPassed = idx < currentStageIndex || (isDelivered && idx === currentStageIndex);
                const isCurrent = idx === currentStageIndex && !isDelivered;
                const isLast = idx === stages.length - 1;

                return (
                  <div key={stage.key} className="relative flex items-start gap-3.5 pb-5 last:pb-0">
                    {!isLast && (
                      <span
                        aria-hidden="true"
                        className={`absolute left-[13px] top-7 bottom-0 w-0.5 ${
                          idx < currentStageIndex ? 'bg-[#1A1714]' : 'bg-[#E8E2D5]'
                        }`}
                      />
                    )}

                    <div
                      className={`relative z-10 w-7 h-7 rounded-full flex items-center justify-center shrink-0 transition-all ${
                        isCurrent
                          ? 'bg-[#F5C443] text-[#1A1714] ring-4 ring-[#F5C443]/25'
                          : isPassed
                            ? 'bg-[#1A1714] text-white'
                            : 'bg-[#FAF8F3] border border-[#D5CCB8] text-transparent'
                      }`}
                    >
                      {isPassed ? (
                        <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                      ) : isCurrent ? (
                        <span className="w-2 h-2 rounded-full bg-[#1A1714]" />
                      ) : null}
                    </div>

                    <div className="flex-1 min-w-0 pt-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`text-sm font-semibold ${
                            isCurrent || isPassed ? 'text-[#1A1714]' : 'text-[#7A736A]'
                          }`}
                        >
                          {stage.label}
                        </span>
                        {isCurrent && (
                          <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[#F5C443]/30 text-[#1A1714]">
                            Current
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#5E5850] mt-0.5">{stage.desc}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Fulfillment Status Card (Pickup Counter or Delivery Route) */}
          {isPickup ? (
            <div className="bg-white rounded-2xl sm:rounded-3xl border border-[#E8E2D5] p-5 sm:p-6 shadow-subtle space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Store className="w-4 h-4 text-[#1A1714]" />
                  <h3 className="font-bold text-sm text-[#1A1714]">Counter Pickup</h3>
                </div>
                <span className="text-xs font-medium text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full">
                  No delivery fee
                </span>
              </div>

              <div className="p-4 rounded-2xl bg-[#FAF8F3] border border-[#E8E2D5] flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-[#1A1714] text-white flex items-center justify-center shrink-0">
                    <Store className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs text-[#5E5850]">Collect from</p>
                    <p className="text-sm font-bold text-[#1A1714] truncate">{order.restaurant_name}</p>
                  </div>
                </div>
                <span className="px-3 py-1 rounded-full bg-white border border-[#E8E2D5] text-xs font-mono font-bold text-[#1A1714] shrink-0">
                  #{order.order_number}
                </span>
              </div>

              <p className="text-xs sm:text-sm text-[#5E5850] leading-relaxed">
                {isDelivered
                  ? `Collected from the ${order.restaurant_name} pickup counter.`
                  : order.status === 'ready'
                    ? `Your order is packed and ready at ${order.restaurant_name}. Show #${order.order_number} at the counter.`
                    : `Your meal is being freshly prepared at ${order.restaurant_name}. We'll update this page as soon as it's ready for pickup.`}
              </p>
            </div>
          ) : (
            <div className="bg-white rounded-2xl sm:rounded-3xl border border-[#E8E2D5] p-5 sm:p-6 shadow-subtle space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Bike className="w-4 h-4 text-[#1A1714]" />
                  <h3 className="font-bold text-sm text-[#1A1714]">Delivery Route</h3>
                </div>
                <span className="text-xs font-medium text-[#5E5850]">
                  {isDelivered
                    ? 'Arrived'
                    : currentStageIndex >= 3
                      ? 'Courier assigned'
                      : 'In kitchen'}
                </span>
              </div>

              <div className="p-4 rounded-2xl bg-[#FAF8F3] border border-[#E8E2D5] space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-[#1A1714] text-white flex items-center justify-center shrink-0">
                      <ChefHat className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[11px] text-[#5E5850]">Kitchen</p>
                      <p className="text-xs sm:text-sm font-bold text-[#1A1714] truncate">
                        {order.restaurant_name}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 min-w-0 text-right">
                    <div className="min-w-0">
                      <p className="text-[11px] text-[#5E5850]">Drop-off</p>
                      <p className="text-xs sm:text-sm font-bold text-[#1A1714] truncate">
                        {order.delivery_address.building_name || 'Campus Drop'}
                      </p>
                    </div>
                    <div className="w-9 h-9 rounded-xl bg-[#F5C443] text-[#1A1714] flex items-center justify-center shrink-0">
                      <PackageCheck className="w-4 h-4" />
                    </div>
                  </div>
                </div>

                {/* Clean Horizontal Progress Track */}
                <div className="space-y-1.5">
                  <div className="h-2 rounded-full bg-[#E8E2D5] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#1A1714] transition-all duration-500"
                      style={{
                        width: `${Math.min(
                          100,
                          Math.max(12, Math.round(((currentStageIndex + 1) / stages.length) * 100))
                        )}%`,
                      }}
                    />
                  </div>
                  <p className="text-xs text-[#5E5850]">
                    {isDelivered
                      ? `Delivered to ${order.delivery_address.building_name || 'your location'}. Enjoy your meal!`
                      : currentStage?.desc}
                  </p>
                </div>
              </div>

              {/* Delivery Person Contact */}
              <div className="p-3.5 rounded-2xl bg-white border border-[#E8E2D5] flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-full bg-[#FAF8F3] border border-[#E8E2D5] flex items-center justify-center shrink-0 text-[#1A1714]">
                    <Phone className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] text-[#5E5850]">Delivery Person Contact</p>
                    <p className="text-sm font-mono font-bold text-[#1A1714]">{courierPhone}</p>
                  </div>
                </div>
                <a
                  href={`tel:${courierPhone.replace(/\s+/g, '')}`}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#F5C443] hover:bg-[#EAB32E] text-[#1A1714] text-xs font-semibold transition-colors shrink-0"
                >
                  <Phone className="w-3.5 h-3.5" />
                  <span>Call Courier</span>
                </a>
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Order Receipt & Delivery Info */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white rounded-2xl sm:rounded-3xl border border-[#E8E2D5] p-5 sm:p-6 shadow-subtle space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base text-[#1A1714]">Your Items</h3>
              <span className="text-xs text-[#5E5850]">
                {order.items.reduce((sum, i) => sum + i.quantity, 0)} items
              </span>
            </div>

            <div className="divide-y divide-[#F2EFE7]">
              {order.items.map((item) => (
                <div key={item.id} className="py-3 first:pt-0 flex items-start justify-between gap-3 text-sm">
                  <div className="min-w-0">
                    <p className="font-semibold text-[#1A1714]">
                      {item.quantity}x {item.food_name}
                    </p>
                    {item.selected_customizations && item.selected_customizations.length > 0 && (
                      <p className="text-xs text-[#5E5850] mt-0.5">
                        {item.selected_customizations.map((c) => c.option_name).join(', ')}
                      </p>
                    )}
                  </div>
                  <span className="font-mono font-semibold text-[#1A1714] shrink-0">
                    {formatCurrency(item.total_price)}
                  </span>
                </div>
              ))}
            </div>

            <div className="pt-3 border-t border-[#E8E2D5] space-y-2 text-xs sm:text-sm">
              <div className="flex items-center justify-between text-[#5E5850]">
                <span>Subtotal</span>
                <span className="font-mono text-[#1A1714]">{formatCurrency(order.subtotal_amount)}</span>
              </div>
              <div className="flex items-center justify-between text-[#5E5850]">
                <span>{isPickup ? 'Pickup Fee' : 'Delivery Fee'}</span>
                <span className="font-mono text-[#1A1714]">
                  {order.delivery_fee === 0 ? 'Free' : formatCurrency(order.delivery_fee)}
                </span>
              </div>
              <div className="flex items-center justify-between text-[#5E5850]">
                <span>GST (5%)</span>
                <span className="font-mono text-[#1A1714]">{formatCurrency(order.tax_amount)}</span>
              </div>
              {order.discount_amount > 0 && (
                <div className="flex items-center justify-between text-emerald-700">
                  <span>Discount</span>
                  <span className="font-mono">-{formatCurrency(order.discount_amount)}</span>
                </div>
              )}
              <div className="pt-2.5 border-t border-[#E8E2D5] flex items-center justify-between text-base font-bold text-[#1A1714]">
                <span>Total</span>
                <span className="font-mono">{formatCurrency(order.total_amount)}</span>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl sm:rounded-3xl border border-[#E8E2D5] p-5 sm:p-6 shadow-subtle space-y-3">
            <div className="flex items-center gap-2">
              {isPickup ? (
                <Store className="w-4 h-4 text-[#1A1714]" />
              ) : (
                <Building2 className="w-4 h-4 text-[#1A1714]" />
              )}
              <h3 className="font-bold text-base text-[#1A1714]">
                {isPickup ? 'Pickup Details' : 'Delivery Details'}
              </h3>
            </div>

            <div className="text-sm space-y-1.5">
              <p className="font-semibold text-[#1A1714]">
                {isPickup ? order.restaurant_name : order.delivery_address.building_name}
              </p>
              {isPickup ? (
                <p className="text-xs text-[#5E5850]">
                  Collect at restaurant counter
                </p>
              ) : (
                (order.delivery_address.room_number ||
                  order.delivery_address.floor ||
                  order.delivery_address.block_wing) && (
                  <p className="text-xs text-[#5E5850]">
                    {[
                      order.delivery_address.room_number,
                      order.delivery_address.block_wing,
                      order.delivery_address.floor,
                    ]
                      .filter(Boolean)
                      .join(' • ')}
                  </p>
                )
              )}

              {order.customer_phone && (
                <p className="text-xs text-[#5E5850] flex items-center gap-1.5 pt-1">
                  <Phone className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {order.customer_phone}
                    {order.alternate_phone ? ` • Alt: ${order.alternate_phone}` : ''}
                  </span>
                </p>
              )}
              {order.student_roll_no && (
                <p className="text-xs text-[#5E5850]">ID / Roll No: {order.student_roll_no}</p>
              )}
            </div>

            {order.special_instructions && (
              <div className="pt-3 border-t border-[#F2EFE7] text-xs">
                <p className="font-semibold text-[#1A1714]">
                  {isPickup ? 'Order note' : 'Delivery note'}
                </p>
                <p className="text-[#5E5850] mt-0.5">{order.special_instructions}</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
