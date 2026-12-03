'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/lib/store/auth-context';
import { useOrders } from '@/lib/store/order-store';
import { useMenu } from '@/lib/store/menu-store';
import { OrderStatus } from '@/types/database';
import { formatCurrency, formatDate } from '@/lib/utils';
import {
  ShieldCheck,
  Plus,
  Lock,
  Loader2,
  ArrowRight,
  Trash2,
  ArrowUpRight,
  Pencil,
} from 'lucide-react';

const ORDER_STAGES: { key: OrderStatus; label: string }[] = [
  { key: 'placed', label: 'Order Sent to Kitchen' },
  { key: 'confirmed', label: 'Kitchen Confirmed' },
  { key: 'preparing', label: 'Cooking & Thermal Packing' },
  { key: 'ready', label: 'Assigned to Cafe Courier' },
  { key: 'out_for_delivery', label: 'Courier on the Way' },
  { key: 'delivered', label: 'Delivered to Doorstep' },
];

export default function AdminDashboard() {
  const { user, isLoading } = useAuth();
  const { orders, updateOrderStatus } = useOrders();
  const { restaurants, coupons, addMenuItem, updateMenuItem, deleteMenuItem, addCoupon, updateCoupon, deleteCoupon, toggleCoupon } = useMenu();

  const [activeTab, setActiveTab] = useState<'overview' | 'menu' | 'canteens' | 'coupons' | 'orders'>('overview');

  // Add / Edit Menu / Combo modal state
  const [isAddMenuOpen, setIsAddMenuOpen] = useState(false);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [itemName, setItemName] = useState('');
  const [itemDesc, setItemDesc] = useState('');
  const [itemCategory, setItemCategory] = useState<'Combo' | 'Non Veg' | 'Veg' | 'Drinks' | 'Snacks'>('Combo');
  const [itemIsVeg, setItemIsVeg] = useState(true);
  const [itemPrice, setItemPrice] = useState('');
  const [itemComparePrice, setItemComparePrice] = useState('');
  const [itemImageUrl, setItemImageUrl] = useState('');

  const [isAddCouponOpen, setIsAddCouponOpen] = useState(false);
  const [editingCouponId, setEditingCouponId] = useState<string | null>(null);
  const [newCode, setNewCode] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newDiscount, setNewDiscount] = useState('');
  const [discountType, setDiscountType] = useState<'percentage' | 'flat'>('flat');
  const [newMinOrder, setNewMinOrder] = useState('100');

  const totalRevenue = orders.reduce((acc, o) => acc + o.total_amount, 0);

  const openAddMenuModal = () => {
    setEditingItemId(null);
    setItemName('');
    setItemDesc('');
    setItemCategory('Combo');
    setItemIsVeg(true);
    setItemPrice('');
    setItemComparePrice('');
    setItemImageUrl('');
    setIsAddMenuOpen(true);
  };

  const openEditMenuModal = (item: (typeof restaurants)[number]['items'] extends (infer T)[] | undefined ? T : never) => {
    setEditingItemId(item.id);
    setItemName(item.name);
    setItemDesc(item.description || '');
    const validCategories = ['Combo', 'Non Veg', 'Veg', 'Drinks', 'Snacks'] as const;
    const matchedCat = validCategories.find((c) => c.toLowerCase() === item.category_name?.toLowerCase()) || 'Veg';
    setItemCategory(matchedCat);
    setItemIsVeg(item.is_veg);
    setItemPrice(String(Math.round(item.price / 100)));
    setItemComparePrice(item.compare_at_price ? String(Math.round(item.compare_at_price / 100)) : '');
    setItemImageUrl(item.image_url || '');
    setIsAddMenuOpen(true);
  };

  const handleCreateMenuItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!itemName.trim() || !itemPrice) return;

    const pricePaise = Math.round(parseFloat(itemPrice) * 100);
    const comparePaise = itemComparePrice ? Math.round(parseFloat(itemComparePrice) * 100) : undefined;
    const payload = {
      name: itemName.trim(),
      description: itemDesc.trim() || 'Freshly prepared wholesome millet dish.',
      category_name: itemCategory,
      price: pricePaise,
      compare_at_price: comparePaise && comparePaise > pricePaise ? comparePaise : undefined,
      is_veg: itemCategory === 'Non Veg' ? false : itemIsVeg,
      is_popular: itemCategory === 'Combo',
      image_url:
        itemImageUrl.trim() ||
        'https://images.unsplash.com/photo-1546833999-b9f581a1996d?auto=format&fit=crop&w=600&q=80',
    };

    if (editingItemId) {
      updateMenuItem(editingItemId, payload);
    } else {
      addMenuItem({
        restaurant_id: restaurants[0]?.id || 'millet-main',
        is_available: true,
        ...payload,
      });
    }

    setIsAddMenuOpen(false);
    setEditingItemId(null);
    setItemName('');
    setItemDesc('');
    setItemPrice('');
    setItemComparePrice('');
    setItemImageUrl('');
  };

  const openAddCouponModal = () => {
    setEditingCouponId(null);
    setNewCode('');
    setNewDesc('');
    setNewDiscount('');
    setDiscountType('flat');
    setNewMinOrder('100');
    setIsAddCouponOpen(true);
  };

  const openEditCouponModal = (c: (typeof coupons)[number]) => {
    setEditingCouponId(c.id);
    setNewCode(c.code);
    setNewDesc(c.description || '');
    setDiscountType(c.discount_type);
    setNewDiscount(
      c.discount_type === 'percentage'
        ? String(c.discount_value)
        : String(Math.round(c.discount_value / 100))
    );
    setNewMinOrder(String(Math.round((c.min_order_amount || 0) / 100)));
    setIsAddCouponOpen(true);
  };

  const handleCreateCoupon = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCode || !newDiscount) return;

    const val = parseFloat(newDiscount);
    const minPaise = Math.round((parseFloat(newMinOrder) || 0) * 100);
    const payload = {
      code: newCode.toUpperCase().trim(),
      description: newDesc.trim() || 'Special campus student discount',
      discount_type: discountType,
      discount_value: discountType === 'percentage' ? val : Math.round(val * 100),
      min_order_amount: minPaise,
    };

    if (editingCouponId) {
      updateCoupon(editingCouponId, payload);
    } else {
      addCoupon({
        ...payload,
        is_active: true,
      });
    }

    setIsAddCouponOpen(false);
    setEditingCouponId(null);
    setNewCode('');
    setNewDesc('');
    setNewDiscount('');
    setNewMinOrder('100');
  };

  if (isLoading) {
    return (
      <div className="max-w-xl mx-auto py-24 px-4 text-center space-y-4">
        <Loader2 className="w-6 h-6 animate-spin mx-auto text-noir-400" />
        <p className="text-xs font-mono text-noir-500">Verifying admin access...</p>
      </div>
    );
  }

  if (!user || user.role !== 'admin') {
    return (
      <div className="max-w-md mx-auto py-24 px-4 text-center space-y-6">
        <div className="w-16 h-16 rounded-full bg-noir-100 dark:bg-noir-900 border border-noir-200 dark:border-noir-800 flex items-center justify-center mx-auto text-black dark:text-white">
          <Lock className="w-7 h-7" />
        </div>
        <div className="space-y-2">
          <h2 className="text-2xl font-bold tracking-tight text-black dark:text-white">Admin Access Required</h2>
          <p className="text-xs text-noir-500 dark:text-noir-400 font-mono">
            Sign in with the administrator account to manage the platform.
          </p>
        </div>
        <Link
          href="/auth/login?redirect=/admin/dashboard"
          className="w-full py-3.5 rounded-full bg-black text-white dark:bg-white dark:text-black hover:bg-noir-800 dark:hover:bg-noir-200 text-xs font-semibold tracking-wide flex items-center justify-center gap-2 transition-colors"
        >
          <span>Sign In as Admin</span>
          <ArrowRight className="w-4 h-4" />
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-noir-200 pb-6">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-6 h-6 text-black" />
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-black">
              Dining & Platform Administration
            </h1>
          </div>
          <p className="text-xs text-noir-500 font-mono">
            Platform Admin: {user?.full_name || 'Admin User'}
          </p>
        </div>
      </div>

      {/* Sidebar + Main Content Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Sidebar Navigation */}
        <aside className="lg:col-span-3 bg-white rounded-3xl border border-noir-200 p-3 shadow-subtle space-y-1 lg:sticky lg:top-24">
          <button
            onClick={() => setActiveTab('overview')}
            className={`w-full flex items-center justify-between px-4 py-2.5 rounded-2xl text-xs font-semibold transition-colors ${
              activeTab === 'overview' ? 'bg-black text-white' : 'text-noir-700 hover:bg-noir-100'
            }`}
          >
            <span>Campus Overview</span>
          </button>
          <button
            onClick={() => setActiveTab('menu')}
            className={`w-full flex items-center justify-between px-4 py-2.5 rounded-2xl text-xs font-semibold transition-colors ${
              activeTab === 'menu' ? 'bg-black text-white' : 'text-noir-700 hover:bg-noir-100'
            }`}
          >
            <span>Menu &amp; Combos</span>
            <span className="font-mono text-[11px] opacity-75">
              {restaurants.reduce((acc, r) => acc + (r.items?.length || 0), 0)}
            </span>
          </button>
          <button
            onClick={() => setActiveTab('canteens')}
            className={`w-full flex items-center justify-between px-4 py-2.5 rounded-2xl text-xs font-semibold transition-colors ${
              activeTab === 'canteens' ? 'bg-black text-white' : 'text-noir-700 hover:bg-noir-100'
            }`}
          >
            <span>Canteens</span>
            <span className="font-mono text-[11px] opacity-75">{restaurants.length}</span>
          </button>
          <button
            onClick={() => setActiveTab('coupons')}
            className={`w-full flex items-center justify-between px-4 py-2.5 rounded-2xl text-xs font-semibold transition-colors ${
              activeTab === 'coupons' ? 'bg-black text-white' : 'text-noir-700 hover:bg-noir-100'
            }`}
          >
            <span>Student Coupons</span>
            <span className="font-mono text-[11px] opacity-75">{coupons.length}</span>
          </button>
          <button
            onClick={() => setActiveTab('orders')}
            className={`w-full flex items-center justify-between px-4 py-2.5 rounded-2xl text-xs font-semibold transition-colors ${
              activeTab === 'orders' ? 'bg-black text-white' : 'text-noir-700 hover:bg-noir-100'
            }`}
          >
            <span>Delivery Log</span>
            <span className="font-mono text-[11px] opacity-75">{orders.length}</span>
          </button>
        </aside>

        {/* Right Main Content */}
        <div className="lg:col-span-9 space-y-8">

      {/* KPI Cards (only on Campus Overview) */}
      {activeTab === 'overview' && (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-noir-200 shadow-subtle space-y-1">
          <p className="text-xs font-mono uppercase text-noir-500">Gross Volume</p>
          <p className="text-2xl font-bold font-mono text-black">{formatCurrency(totalRevenue)}</p>
          <p className="text-[11px] text-emerald-600 font-mono">All campus blocks</p>
        </div>
        <div className="bg-white p-5 rounded-2xl border border-noir-200 shadow-subtle space-y-1">
          <p className="text-xs font-mono uppercase text-noir-500">Campus Outlets</p>
          <p className="text-2xl font-bold font-mono text-black">{restaurants.length}</p>
          <p className="text-[11px] text-noir-500 font-mono">MILLET CAFE Kitchens</p>
        </div>
        <div className="bg-white p-5 rounded-2xl border border-noir-200 shadow-subtle space-y-1">
          <p className="text-xs font-mono uppercase text-noir-500">In Transit Orders</p>
          <p className="text-2xl font-bold font-mono text-black">
            {orders.filter((o) => o.status === 'out_for_delivery').length}
          </p>
          <p className="text-[11px] text-noir-500 font-mono">Active on delivery route</p>
        </div>
        <div className="bg-white p-5 rounded-2xl border border-noir-200 shadow-subtle space-y-1">
          <p className="text-xs font-mono uppercase text-noir-500">Total Deliveries</p>
          <p className="text-2xl font-bold font-mono text-black">{orders.length}</p>
          <p className="text-[11px] text-emerald-600 font-mono">100% successful drop-offs</p>
        </div>
      </div>
      )}

      {/* Tab: Overview */}
      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white p-6 rounded-3xl border border-noir-200 shadow-subtle space-y-4">
            <h3 className="font-bold text-sm text-black">Recent Orders</h3>
            <div className="divide-y divide-noir-100">
              {orders.slice(0, 5).map((o) => (
                <div key={o.id} className="py-2.5 flex items-center justify-between text-xs">
                  <div>
                    <span className="font-mono font-bold text-black">#{o.order_number}</span>
                    <p className="text-noir-500">
                      {o.customer_name} • {o.delivery_address.room_number}, {o.delivery_address.building_name}
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="font-mono font-bold text-black">{formatCurrency(o.total_amount)}</span>
                    <p className="text-[10px] uppercase font-mono text-noir-400">{o.status}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white p-6 rounded-3xl border border-noir-200 shadow-subtle space-y-4">
            <h3 className="font-bold text-sm text-black">Quality & Policy Compliance</h3>
            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between p-3 rounded-xl bg-noir-50 border border-noir-200">
                <span>Campus Delivery Hours</span>
                <span className="font-mono text-emerald-700 font-bold">ACTIVE (7:00 AM – 11:00 PM)</span>
              </div>
              <div className="flex items-center justify-between p-3 rounded-xl bg-noir-50 border border-noir-200">
                <span>Campus Security Protocol</span>
                <span className="font-mono text-emerald-700 font-bold">VERIFIED (Designated Drop Zones)</span>
              </div>
              <div className="flex items-center justify-between p-3 rounded-xl bg-noir-50 border border-noir-200">
                <span>Organic Food Quality Audit</span>
                <span className="font-mono text-emerald-700 font-bold">PASS (A+ RATING)</span>
              </div>
              <div className="flex items-center justify-between p-3 rounded-xl bg-noir-50 border border-noir-200">
                <span>Customer UPI Security</span>
                <span className="font-mono text-emerald-700 font-bold">256-BIT ENCRYPTED</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab: Menu & Combos */}
      {activeTab === 'menu' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="font-bold text-base text-black">Menu Items &amp; Discounted Combos</h3>
            <button
              onClick={openAddMenuModal}
              className="flex items-center gap-1.5 px-4 py-2 rounded-full bg-black text-white hover:bg-noir-800 text-xs font-semibold transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Menu / Combo</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {restaurants.flatMap((r) => r.items || []).map((item) => (
              <div
                key={item.id}
                className="bg-white rounded-2xl border border-noir-200 p-4 shadow-subtle flex flex-col justify-between gap-3"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded-full bg-noir-100 border border-noir-200 text-noir-700">
                      {item.category_name || 'Menu'}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => updateMenuItem(item.id, { is_available: !item.is_available })}
                        className={`text-[10px] font-mono uppercase px-2 py-0.5 rounded-full border ${
                          item.is_available !== false
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-noir-100 text-noir-500 border-noir-300'
                        }`}
                      >
                        {item.is_available !== false ? 'Available' : 'Hidden'}
                      </button>
                      <button
                        onClick={() => openEditMenuModal(item)}
                        title="Edit item"
                        className="p-1 text-noir-400 hover:text-black transition-colors"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => deleteMenuItem(item.id)}
                        title="Delete item"
                        className="p-1 text-noir-400 hover:text-red-600 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <h4 className="font-bold text-sm text-black">{item.name}</h4>
                  <p className="text-xs text-noir-500 line-clamp-2">{item.description}</p>
                </div>

                <div className="pt-2 border-t border-noir-100 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-sm text-black">{formatCurrency(item.price)}</span>
                    {item.compare_at_price && item.compare_at_price > item.price && (
                      <span className="font-mono text-xs text-noir-400 line-through">
                        {formatCurrency(item.compare_at_price)}
                      </span>
                    )}
                  </div>
                  <span className="text-[10px] font-mono text-noir-400">
                    {item.is_veg ? 'VEG' : 'NON-VEG'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab: Canteens */}
      {activeTab === 'canteens' && (
        <div className="bg-white rounded-3xl border border-noir-200 overflow-hidden shadow-subtle divide-y divide-noir-100">
          {restaurants.map((r) => (
            <div key={r.id} className="p-4 sm:p-5 flex items-center justify-between gap-4 text-xs">
              <div className="flex items-center gap-4">
                <img src={r.cover_image} alt={r.name} className="w-14 h-14 rounded-xl object-cover" />
                <div>
                  <h4 className="font-bold text-sm text-black">{r.name}</h4>
                  <p className="text-noir-500">{r.address}</p>
                  <p className="text-noir-400 font-mono">
                    Rating {r.rating}★ • Delivery Fee {formatCurrency(r.delivery_fee)}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span className="px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-300 font-mono text-[10px] uppercase font-bold">
                  Active Canteen
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Tab: Coupons */}
      {activeTab === 'coupons' && (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-black">Student Coupons</h2>
            <button
              onClick={openAddCouponModal}
              className="flex items-center gap-1.5 px-4 py-2 rounded-full bg-black text-white hover:bg-noir-800 text-xs font-semibold transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Issue Coupon</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {coupons.map((c) => (
              <div
                key={c.id}
                className="bg-white rounded-2xl border border-noir-200 p-5 shadow-subtle space-y-3 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-bold text-base text-black">{c.code}</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => toggleCoupon(c.id)}
                        className={`text-[10px] font-mono uppercase px-2.5 py-0.5 rounded-full border ${
                          c.is_active
                            ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                            : 'border-noir-300 bg-noir-100 text-noir-500'
                        }`}
                      >
                        {c.is_active ? 'Active' : 'Disabled'}
                      </button>
                      <button
                        onClick={() => openEditCouponModal(c)}
                        title="Edit coupon"
                        className="p-1 text-noir-400 hover:text-black transition-colors"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => deleteCoupon(c.id)}
                        title="Delete coupon"
                        className="p-1 text-noir-400 hover:text-red-600 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <p className="text-xs text-noir-600 mt-1">{c.description}</p>
                </div>

                <div className="pt-2 border-t border-noir-100 flex items-center justify-between text-xs font-mono text-noir-500">
                  <span>
                    {c.discount_type === 'percentage'
                      ? `${c.discount_value}% Off`
                      : `Flat ${formatCurrency(c.discount_value)}`}
                  </span>
                  <span>Min {formatCurrency(c.min_order_amount)}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab: Orders */}
      {activeTab === 'orders' && (
        <div className="bg-white rounded-3xl border border-noir-200 overflow-hidden shadow-subtle">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-noir-50 border-b border-noir-200 font-mono text-noir-500 uppercase text-[11px]">
                <tr>
                  <th className="p-4">Order Ref</th>
                  <th className="p-4">Student</th>
                  <th className="p-4">Location & Desk</th>
                  <th className="p-4">Outlet</th>
                  <th className="p-4">Amount</th>
                  <th className="p-4">Tracking Stage</th>
                  <th className="p-4">Time</th>
                  <th className="p-4">Order Page</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-noir-100">
                {orders.map((o) => (
                  <tr key={o.id} className="hover:bg-noir-50/50">
                    <td className="p-4 font-mono font-bold text-black">{o.order_number}</td>
                    <td className="p-4">
                      {o.customer_name} ({o.student_roll_no || 'Student'})
                    </td>
                    <td className="p-4 font-semibold text-black">
                      {o.delivery_address.building_name}
                    </td>
                    <td className="p-4">{o.restaurant_name}</td>
                    <td className="p-4 font-mono font-bold">{formatCurrency(o.total_amount)}</td>
                    <td className="p-4">
                      <select
                        value={o.status}
                        onChange={(e) => updateOrderStatus(o.id, e.target.value as OrderStatus)}
                        className="p-1.5 rounded-lg border border-noir-300 text-[11px] font-mono bg-white"
                      >
                        {ORDER_STAGES.map((s) => (
                          <option key={s.key} value={s.key}>
                            {s.label}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="p-4 text-noir-400 font-mono">{formatDate(o.created_at)}</td>
                    <td className="p-4">
                      <Link
                        href={`/orders/${o.id}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-black text-white text-[11px] font-semibold hover:bg-noir-800 transition-colors"
                      >
                        <span>Track</span>
                        <ArrowUpRight className="w-3 h-3" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
        </div>
      </div>

      {/* Add Menu / Combo Modal */}
      {isAddMenuOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 border border-noir-200 shadow-2xl space-y-4">
            <h3 className="font-bold text-base text-black">
              {editingItemId ? 'Edit Menu Item / Combo' : 'Add Menu Item / Combo'}
            </h3>

            <form onSubmit={handleCreateMenuItem} className="space-y-3">
              <div>
                <label className="text-xs font-mono uppercase text-noir-500">Item / Combo Name</label>
                <input
                  type="text"
                  required
                  value={itemName}
                  onChange={(e) => setItemName(e.target.value)}
                  placeholder="e.g. Millet Power Combo"
                  className="w-full mt-1 p-2.5 rounded-xl border border-noir-300 text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-mono uppercase text-noir-500">Category</label>
                  <select
                    value={itemCategory}
                    onChange={(e) => setItemCategory(e.target.value as typeof itemCategory)}
                    className="w-full mt-1 p-2.5 rounded-xl border border-noir-300 text-xs bg-white"
                  >
                    <option value="Combo">Combo</option>
                    <option value="Veg">Veg</option>
                    <option value="Non Veg">Non Veg</option>
                    <option value="Drinks">Drinks</option>
                    <option value="Snacks">Snacks</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-mono uppercase text-noir-500">Dietary</label>
                  <select
                    value={itemIsVeg ? 'veg' : 'non-veg'}
                    onChange={(e) => setItemIsVeg(e.target.value === 'veg')}
                    disabled={itemCategory === 'Non Veg'}
                    className="w-full mt-1 p-2.5 rounded-xl border border-noir-300 text-xs bg-white"
                  >
                    <option value="veg">Veg</option>
                    <option value="non-veg">Non Veg</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-mono uppercase text-noir-500">Selling Price (₹)</label>
                  <input
                    type="number"
                    required
                    min="1"
                    value={itemPrice}
                    onChange={(e) => setItemPrice(e.target.value)}
                    placeholder="e.g. 199"
                    className="w-full mt-1 p-2.5 rounded-xl border border-noir-300 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="text-xs font-mono uppercase text-noir-500">Original Price (₹)</label>
                  <input
                    type="number"
                    min="1"
                    value={itemComparePrice}
                    onChange={(e) => setItemComparePrice(e.target.value)}
                    placeholder="Optional (for discount)"
                    className="w-full mt-1 p-2.5 rounded-xl border border-noir-300 text-xs font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-mono uppercase text-noir-500">Description</label>
                <textarea
                  rows={2}
                  value={itemDesc}
                  onChange={(e) => setItemDesc(e.target.value)}
                  placeholder="Describe the dish or combo items..."
                  className="w-full mt-1 p-2.5 rounded-xl border border-noir-300 text-xs"
                />
              </div>

              <div>
                <label className="text-xs font-mono uppercase text-noir-500">Image URL (Optional)</label>
                <input
                  type="url"
                  value={itemImageUrl}
                  onChange={(e) => setItemImageUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full mt-1 p-2.5 rounded-xl border border-noir-300 text-xs"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsAddMenuOpen(false)}
                  className="flex-1 py-2.5 rounded-full border border-noir-300 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-full bg-black text-white text-xs font-semibold hover:bg-noir-800"
                >
                  {editingItemId ? 'Update Item' : 'Save Item'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add / Edit Coupon Modal */}
      {isAddCouponOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 border border-noir-200 shadow-2xl space-y-4">
            <h3 className="font-bold text-base text-black">
              {editingCouponId ? 'Edit Student Coupon' : 'Issue Student Coupon'}
            </h3>

            <form onSubmit={handleCreateCoupon} className="space-y-3">
              <div>
                <label className="text-xs font-mono uppercase text-noir-500">Coupon Code</label>
                <input
                  type="text"
                  required
                  value={newCode}
                  onChange={(e) => setNewCode(e.target.value)}
                  placeholder="e.g. MIDNIGHT30"
                  className="w-full mt-1 p-2.5 rounded-xl border border-noir-300 text-xs font-mono uppercase"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-mono uppercase text-noir-500">Discount Type</label>
                  <select
                    value={discountType}
                    onChange={(e) => setDiscountType(e.target.value as 'flat' | 'percentage')}
                    className="w-full mt-1 p-2.5 rounded-xl border border-noir-300 text-xs bg-white"
                  >
                    <option value="flat">Flat (₹)</option>
                    <option value="percentage">Percentage (%)</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-mono uppercase text-noir-500">
                    {discountType === 'percentage' ? 'Discount (%)' : 'Discount (₹)'}
                  </label>
                  <input
                    type="number"
                    required
                    min="1"
                    value={newDiscount}
                    onChange={(e) => setNewDiscount(e.target.value)}
                    placeholder={discountType === 'percentage' ? '15' : '30'}
                    className="w-full mt-1 p-2.5 rounded-xl border border-noir-300 text-xs font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-mono uppercase text-noir-500">Min Order Amount (₹)</label>
                <input
                  type="number"
                  min="0"
                  value={newMinOrder}
                  onChange={(e) => setNewMinOrder(e.target.value)}
                  placeholder="100"
                  className="w-full mt-1 p-2.5 rounded-xl border border-noir-300 text-xs font-mono"
                />
              </div>

              <div>
                <label className="text-xs font-mono uppercase text-noir-500">Description</label>
                <input
                  type="text"
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder="Flat ₹30 off on midnight orders"
                  className="w-full mt-1 p-2.5 rounded-xl border border-noir-300 text-xs"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsAddCouponOpen(false)}
                  className="flex-1 py-2.5 rounded-full border border-noir-300 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-full bg-black text-white text-xs font-semibold hover:bg-noir-800"
                >
                  {editingCouponId ? 'Update Coupon' : 'Publish Coupon'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
