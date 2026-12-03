'use client';

import React, { useState, useEffect } from 'react';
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
  ArrowDownLeft,
  Pencil,
  LayoutDashboard,
  UtensilsCrossed,
  Store,
  TicketPercent,
  Truck,
  SlidersHorizontal,
  Check,
  ExternalLink,
  Menu,
  TrendingUp,
  IndianRupee,
  ShoppingBag,
} from 'lucide-react';

const ORDER_STAGES: { key: OrderStatus; label: string }[] = [
  { key: 'placed', label: 'Order Sent to Kitchen' },
  { key: 'confirmed', label: 'Kitchen Confirmed' },
  { key: 'preparing', label: 'Cooking & Thermal Packing' },
  { key: 'ready', label: 'Assigned to Cafe Courier' },
  { key: 'out_for_delivery', label: 'Courier on the Way' },
  { key: 'delivered', label: 'Delivered to Doorstep' },
];

type AdminTab = 'overview' | 'menu' | 'canteens' | 'coupons' | 'orders' | 'storefront';

export default function AdminDashboard() {
  const { user, isLoading } = useAuth();
  const { orders, updateOrderStatus } = useOrders();
  const {
    restaurants,
    coupons,
    siteSettings,
    addMenuItem,
    updateMenuItem,
    deleteMenuItem,
    updateOutlet,
    updateSiteSettings,
    addCoupon,
    updateCoupon,
    deleteCoupon,
    toggleCoupon,
  } = useMenu();

  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [menuSearch, setMenuSearch] = useState('');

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

  // Add / Edit Coupon modal state
  const [isAddCouponOpen, setIsAddCouponOpen] = useState(false);
  const [editingCouponId, setEditingCouponId] = useState<string | null>(null);
  const [newCode, setNewCode] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newDiscount, setNewDiscount] = useState('');
  const [discountType, setDiscountType] = useState<'percentage' | 'flat'>('flat');
  const [newMinOrder, setNewMinOrder] = useState('100');

  // Outlet settings form state
  const mainOutlet = restaurants[0];
  const [outletName, setOutletName] = useState(mainOutlet?.name || '');
  const [outletAddress, setOutletAddress] = useState(mainOutlet?.address || '');
  const [outletFee, setOutletFee] = useState(String(Math.round((mainOutlet?.delivery_fee || 0) / 100)));
  const [outletMinOrder, setOutletMinOrder] = useState(String(Math.round((mainOutlet?.minimum_order || 0) / 100)));
  const [outletOpenTime, setOutletOpenTime] = useState(mainOutlet?.opening_time || '07:00 AM');
  const [outletCloseTime, setOutletCloseTime] = useState(mainOutlet?.closing_time || '11:00 PM');
  const [outletSaved, setOutletSaved] = useState(false);

  // Storefront settings form state
  const [brandName, setBrandName] = useState(siteSettings.brandName);
  const [menuTitle, setMenuTitle] = useState(siteSettings.menuTitle);
  const [footerTagline, setFooterTagline] = useState(siteSettings.footerTagline);
  const [operatingHours, setOperatingHours] = useState(siteSettings.operatingHours);
  const [newLocationInput, setNewLocationInput] = useState('');
  const [storefrontSaved, setStorefrontSaved] = useState(false);

  useEffect(() => {
    if (mainOutlet) {
      setOutletName(mainOutlet.name);
      setOutletAddress(mainOutlet.address);
      setOutletFee(String(Math.round((mainOutlet.delivery_fee || 0) / 100)));
      setOutletMinOrder(String(Math.round((mainOutlet.minimum_order || 0) / 100)));
      setOutletOpenTime(mainOutlet.opening_time || '07:00 AM');
      setOutletCloseTime(mainOutlet.closing_time || '11:00 PM');
    }
  }, [mainOutlet]);

  useEffect(() => {
    setBrandName(siteSettings.brandName);
    setMenuTitle(siteSettings.menuTitle);
    setFooterTagline(siteSettings.footerTagline);
    setOperatingHours(siteSettings.operatingHours);
  }, [siteSettings]);

  const totalRevenue = orders.reduce((acc, o) => acc + o.total_amount, 0);
  const avgOrderValue = orders.length > 0 ? Math.round(totalRevenue / orders.length) : 0;
  const deliveredCount = orders.filter((o) => o.status === 'delivered').length;
  const fulfillmentRate = orders.length > 0 ? Math.round((deliveredCount / orders.length) * 100) : 100;
  const totalMenuCount = restaurants.reduce((acc, r) => acc + (r.items?.length || 0), 0);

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
        restaurant_id: mainOutlet?.id || 'millet-main',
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

  const handleSaveOutlet = (e: React.FormEvent) => {
    e.preventDefault();
    if (!mainOutlet) return;
    updateOutlet(mainOutlet.id, {
      name: outletName.trim() || mainOutlet.name,
      address: outletAddress.trim() || mainOutlet.address,
      delivery_fee: Math.round((parseFloat(outletFee) || 0) * 100),
      minimum_order: Math.round((parseFloat(outletMinOrder) || 0) * 100),
      opening_time: outletOpenTime.trim() || mainOutlet.opening_time,
      closing_time: outletCloseTime.trim() || mainOutlet.closing_time,
    });
    setOutletSaved(true);
    setTimeout(() => setOutletSaved(false), 2000);
  };

  const handleSaveStorefront = (e: React.FormEvent) => {
    e.preventDefault();
    updateSiteSettings({
      brandName: brandName.trim() || 'MILLET CAFE',
      menuTitle: menuTitle.trim() || 'Food Menu',
      footerTagline: footerTagline.trim(),
      operatingHours: operatingHours.trim(),
    });
    setStorefrontSaved(true);
    setTimeout(() => setStorefrontSaved(false), 2000);
  };

  const handleAddDeliveryLocation = (e: React.FormEvent) => {
    e.preventDefault();
    const loc = newLocationInput.trim();
    if (!loc || siteSettings.deliveryLocations.includes(loc)) return;
    updateSiteSettings({
      deliveryLocations: [...siteSettings.deliveryLocations, loc],
    });
    setNewLocationInput('');
  };

  const handleRemoveDeliveryLocation = (loc: string) => {
    if (siteSettings.deliveryLocations.length <= 1) return;
    updateSiteSettings({
      deliveryLocations: siteSettings.deliveryLocations.filter((l) => l !== loc),
    });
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

  const navItems: { id: AdminTab; label: string; icon: React.ReactNode; count?: number }[] = [
    { id: 'overview', label: 'Dashboard', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'menu', label: 'Menu & Combos', icon: <UtensilsCrossed className="w-4 h-4" />, count: totalMenuCount },
    { id: 'canteens', label: 'Outlet Settings', icon: <Store className="w-4 h-4" />, count: restaurants.length },
    { id: 'coupons', label: 'Discount Coupons', icon: <TicketPercent className="w-4 h-4" />, count: coupons.length },
    { id: 'orders', label: 'Order Tracking', icon: <Truck className="w-4 h-4" />, count: orders.length },
    { id: 'storefront', label: 'Storefront', icon: <SlidersHorizontal className="w-4 h-4" /> },
  ];

  const filteredMenuItems = restaurants
    .flatMap((r) => r.items || [])
    .filter((item) => {
      if (!menuSearch.trim()) return true;
      const q = menuSearch.toLowerCase();
      return (
        item.name.toLowerCase().includes(q) ||
        (item.category_name || '').toLowerCase().includes(q)
      );
    });

  const barData = [
    { label: '1', activity: 34, goal: 58 },
    { label: '2', activity: 46, goal: 78 },
    { label: '3', activity: 54, goal: 90 },
    { label: '4', activity: 32, goal: 54 },
    { label: '5', activity: 32, goal: 54 },
    { label: '6', activity: 26, goal: 42 },
    { label: '7', activity: 48, goal: 78 },
    { label: '8', activity: 48, goal: 78 },
    { label: '9', activity: 35, goal: 60 },
    { label: '10', activity: 46, goal: 78 },
  ];

  const sparkBars = [38, 52, 34, 62, 48, 72, 56, 44, 68, 86, 54, 42];
  const ringRadius = 42;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference - (fulfillmentRate / 100) * ringCircumference;

  return (
    <div className="min-h-[calc(100vh-5rem)] bg-[#F6F8FC] dark:bg-[#09090B] flex transition-colors">
      {/* Left Deep Indigo/Navy Sidebar */}
      {sidebarOpen && (
        <aside className="w-60 shrink-0 bg-[#130B43] text-white flex flex-col justify-between p-5 border-r border-white/10">
          <div className="space-y-8">
            {/* Sidebar Brand */}
            <div className="flex items-center gap-2.5 px-1">
              <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-cyan-400 to-blue-600 flex items-center justify-center shadow-sm">
                <ShieldCheck className="w-4 h-4 text-white" />
              </div>
              <span className="font-bold text-base tracking-tight text-white truncate">
                {siteSettings.brandName}
              </span>
            </div>

            {/* Vertical Nav */}
            <nav className="space-y-1.5">
              {navItems.map((nav) => {
                const isActive = activeTab === nav.id;
                return (
                  <button
                    key={nav.id}
                    onClick={() => setActiveTab(nav.id)}
                    className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-medium transition-all ${
                      isActive
                        ? 'bg-white/10 text-[#38BDF8]'
                        : 'text-white/70 hover:text-white hover:bg-white/5'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      {nav.icon}
                      <span>{nav.label}</span>
                    </span>
                    {typeof nav.count === 'number' && (
                      <span className="font-mono text-[10px] px-1.5 py-0.5 rounded-md bg-white/10 text-white/80">
                        {nav.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Bottom Action Button */}
          <button
            onClick={() => {
              setActiveTab('menu');
              openAddMenuModal();
            }}
            className="w-full py-2.5 px-4 rounded-xl bg-[#00C2FF] hover:bg-[#0EA5E9] text-white text-xs font-semibold flex items-center justify-center gap-1.5 shadow-sm transition-colors keep-black"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add new entry</span>
          </button>
        </aside>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Utility Bar */}
        <header className="h-16 px-6 bg-white dark:bg-[#111114] border-b border-noir-200/80 dark:border-noir-800 flex items-center justify-between gap-4">
          <button
            onClick={() => setSidebarOpen((prev) => !prev)}
            className="inline-flex items-center gap-2 text-xs font-medium text-noir-600 dark:text-noir-300 hover:text-black dark:hover:text-white transition-colors"
          >
            <Menu className="w-4 h-4" />
            <span>{sidebarOpen ? 'Hide Menu' : 'Show Menu'}</span>
          </button>

          <div className="flex items-center gap-4">
            <Link
              href="/"
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-noir-200 dark:border-noir-800 text-xs font-medium text-noir-700 dark:text-noir-300 hover:bg-noir-100 dark:hover:bg-noir-800 transition-colors"
            >
              <span>View Storefront</span>
              <ExternalLink className="w-3 h-3" />
            </Link>
            <div className="flex items-center gap-2.5">
              <span className="text-xs font-semibold text-black dark:text-white">
                {user?.full_name || 'Admin'}
              </span>
              <div className="w-8 h-8 rounded-full bg-[#130B43] text-white flex items-center justify-center text-xs font-bold font-mono">
                {(user?.full_name || 'A').charAt(0)}
              </div>
            </div>
          </div>
        </header>

        {/* Dashboard Body */}
        <div className="p-6 lg:p-8 space-y-6 max-w-7xl w-full mx-auto">
          {/* OVERVIEW TAB */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              {/* Top 4 KPI Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
                <div className="bg-white dark:bg-[#121216] rounded-2xl border border-noir-200/70 dark:border-noir-800 p-5 shadow-2xs flex flex-col justify-between gap-4">
                  <div>
                    <p className="text-2xl font-extrabold font-mono text-[#130B43] dark:text-white">
                      {orders.length}
                    </p>
                    <p className="text-xs text-noir-500 mt-0.5">Number of Orders</p>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-emerald-500">↑ 25%</span>
                    <div className="w-10 h-10 rounded-xl bg-amber-400 text-white flex items-center justify-center shadow-xs">
                      <ShoppingBag className="w-4 h-4" />
                    </div>
                  </div>
                </div>

                <div className="bg-white dark:bg-[#121216] rounded-2xl border border-noir-200/70 dark:border-noir-800 p-5 shadow-2xs flex flex-col justify-between gap-4">
                  <div>
                    <p className="text-2xl font-extrabold font-mono text-[#130B43] dark:text-white">
                      {formatCurrency(totalRevenue)}
                    </p>
                    <p className="text-xs text-noir-500 mt-0.5">Sales Revenue</p>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-emerald-500">↑ 15%</span>
                    <div className="w-10 h-10 rounded-xl bg-cyan-400 text-white flex items-center justify-center shadow-xs">
                      <TrendingUp className="w-4 h-4" />
                    </div>
                  </div>
                </div>

                <div className="bg-white dark:bg-[#121216] rounded-2xl border border-noir-200/70 dark:border-noir-800 p-5 shadow-2xs flex flex-col justify-between gap-4">
                  <div>
                    <p className="text-2xl font-extrabold font-mono text-[#130B43] dark:text-white">
                      {formatCurrency(avgOrderValue)}
                    </p>
                    <p className="text-xs text-noir-500 mt-0.5">Average Order</p>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-emerald-500">↑ 8%</span>
                    <div className="w-10 h-10 rounded-xl bg-emerald-500 text-white flex items-center justify-center shadow-xs">
                      <IndianRupee className="w-4 h-4" />
                    </div>
                  </div>
                </div>

                <div className="bg-white dark:bg-[#121216] rounded-2xl border border-noir-200/70 dark:border-noir-800 p-5 shadow-2xs flex flex-col justify-between gap-4">
                  <div>
                    <p className="text-2xl font-extrabold font-mono text-[#130B43] dark:text-white">
                      {totalMenuCount}
                    </p>
                    <p className="text-xs text-noir-500 mt-0.5">Active Menu Items</p>
                  </div>
                  <div className="flex items-end gap-1 h-9">
                    {sparkBars.map((h, i) => (
                      <div
                        key={i}
                        style={{ height: `${h}%` }}
                        className="flex-1 rounded-t-sm bg-gradient-to-t from-violet-600 to-indigo-400"
                      />
                    ))}
                  </div>
                </div>
              </div>

              {/* Charts + Right Activity Feed */}
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
                {/* Left 8 Columns: Overview Bar Chart + 2 Bottom Cards */}
                <div className="xl:col-span-8 space-y-6">
                  {/* Dual Bar Chart */}
                  <div className="bg-white dark:bg-[#121216] rounded-2xl border border-noir-200/70 dark:border-noir-800 p-6 shadow-2xs space-y-6">
                    <div className="flex items-center justify-between">
                      <h3 className="font-bold text-sm text-[#130B43] dark:text-white">Cafe Overview</h3>
                      <div className="flex items-center gap-4 text-[11px] text-noir-500">
                        <span className="flex items-center gap-1.5">
                          <span className="w-2 h-2 rounded-full bg-cyan-400" /> Activity
                        </span>
                        <span className="flex items-center gap-1.5">
                          <span className="w-2 h-2 rounded-full bg-[#2E1A8A]" /> Goal
                        </span>
                      </div>
                    </div>

                    <div className="h-48 flex items-end justify-between gap-2 sm:gap-4 pt-4 border-b border-noir-100 dark:border-noir-800 pb-2">
                      {barData.map((d) => (
                        <div key={d.label} className="flex-1 flex flex-col items-center gap-2 h-full justify-end">
                          <div className="flex items-end gap-1 w-full justify-center h-full">
                            <div
                              style={{ height: `${d.activity}%` }}
                              className="w-2 sm:w-2.5 rounded-t-full bg-gradient-to-t from-cyan-400 to-sky-400"
                            />
                            <div
                              style={{ height: `${d.goal}%` }}
                              className="w-2 sm:w-2.5 rounded-t-full bg-gradient-to-t from-blue-600 to-[#1E116A]"
                            />
                          </div>
                          <span className="text-[10px] font-mono text-noir-400">{d.label}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Bottom 2 Cards */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {/* Fulfillment Ring */}
                    <div className="bg-white dark:bg-[#121216] rounded-2xl border border-noir-200/70 dark:border-noir-800 p-6 shadow-2xs space-y-4">
                      <div className="flex items-center justify-between">
                        <h3 className="font-bold text-sm text-[#130B43] dark:text-white">Order Fulfillment</h3>
                        <span className="text-[11px] text-noir-400 font-mono">Live</span>
                      </div>
                      <div className="flex items-center gap-6">
                        <div className="relative w-28 h-28 shrink-0">
                          <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100">
                            <circle
                              cx="50"
                              cy="50"
                              r={ringRadius}
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="8"
                              className="text-noir-100 dark:text-noir-800"
                            />
                            <circle
                              cx="50"
                              cy="50"
                              r={ringRadius}
                              fill="none"
                              stroke="url(#ringGrad)"
                              strokeWidth="8"
                              strokeLinecap="round"
                              strokeDasharray={ringCircumference}
                              strokeDashoffset={ringOffset}
                            />
                            <defs>
                              <linearGradient id="ringGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                                <stop offset="0%" stopColor="#00C2FF" />
                                <stop offset="100%" stopColor="#3B23B5" />
                              </linearGradient>
                            </defs>
                          </svg>
                          <div className="absolute inset-0 flex items-center justify-center">
                            <span className="text-xl font-extrabold font-mono text-[#130B43] dark:text-white">
                              {fulfillmentRate}%
                            </span>
                          </div>
                        </div>
                        <div className="space-y-1.5">
                          <p className="text-[11px] text-noir-400">System status</p>
                          <p className="text-xs font-bold font-mono text-[#130B43] dark:text-white flex items-center gap-1.5">
                            <span className="w-2 h-2 rounded-full bg-cyan-400" />
                            OPTIMUM
                          </p>
                          <p className="text-[11px] text-noir-500">
                            {deliveredCount} of {orders.length} orders delivered
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Order Analytics Area Chart */}
                    <div className="bg-white dark:bg-[#121216] rounded-2xl border border-noir-200/70 dark:border-noir-800 p-6 shadow-2xs space-y-4">
                      <h3 className="font-bold text-sm text-[#130B43] dark:text-white">Sales Analytics</h3>
                      <div className="h-32 w-full">
                        <svg viewBox="0 0 240 100" className="w-full h-full overflow-visible">
                          <defs>
                            <linearGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.35" />
                              <stop offset="100%" stopColor="#38BDF8" stopOpacity="0.0" />
                            </linearGradient>
                          </defs>
                          <path
                            d="M0 70 Q 30 45, 60 55 T 110 30 T 165 65 T 210 35 L 240 42 L 240 100 L 0 100 Z"
                            fill="url(#areaGrad)"
                          />
                          <path
                            d="M0 70 Q 30 45, 60 55 T 110 30 T 165 65 T 210 35 L 240 42"
                            fill="none"
                            stroke="#64748B"
                            strokeWidth="2"
                          />
                          <circle cx="195" cy="40" r="4" fill="#3B23B5" stroke="#FFFFFF" strokeWidth="2" />
                        </svg>
                      </div>
                      <div className="flex justify-between text-[10px] font-mono text-noir-400 px-1">
                        <span>M</span><span>T</span><span>W</span><span>T</span><span>F</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Right 4 Columns: Recent Activity Feed */}
                <div className="xl:col-span-4 space-y-4">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-mono text-noir-400">
                      {new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                    </p>
                    <button
                      onClick={() => setActiveTab('orders')}
                      className="text-xs font-semibold text-[#3B23B5] dark:text-cyan-400 hover:underline"
                    >
                      All Orders →
                    </button>
                  </div>

                  <div className="space-y-3">
                    {orders.slice(0, 5).map((o, idx) => (
                      <Link
                        key={o.id}
                        href={`/orders/${o.id}`}
                        className="bg-white dark:bg-[#121216] rounded-2xl border border-noir-200/70 dark:border-noir-800 p-4 shadow-2xs flex items-center justify-between gap-3 hover:border-cyan-400 transition-colors"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                              idx % 2 === 0
                                ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40'
                                : 'bg-amber-50 text-amber-600 dark:bg-amber-950/40'
                            }`}
                          >
                            {idx % 2 === 0 ? (
                              <ArrowUpRight className="w-4 h-4" />
                            ) : (
                              <ArrowDownLeft className="w-4 h-4" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-[#130B43] dark:text-white truncate">
                              Order #{o.order_number}
                            </p>
                            <p className="text-[11px] text-noir-500 truncate">
                              {o.customer_name} • {o.delivery_address.building_name}
                            </p>
                          </div>
                        </div>
                        <span className="font-mono text-xs font-bold text-black dark:text-white shrink-0">
                          {formatCurrency(o.total_amount)}
                        </span>
                      </Link>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB: MENU & COMBOS */}
          {activeTab === 'menu' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-bold text-lg text-black">Menu Items &amp; Discounted Combos</h2>
                  <p className="text-xs text-noir-500 font-mono">
                    Changes reflect immediately on the customer menu
                  </p>
                </div>
                <button
                  onClick={openAddMenuModal}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-full bg-black text-white hover:bg-noir-800 text-xs font-semibold transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Menu / Combo</span>
                </button>
              </div>

              <input
                type="text"
                value={menuSearch}
                onChange={(e) => setMenuSearch(e.target.value)}
                placeholder="Filter menu items by name or category..."
                className="w-full px-4 py-2.5 rounded-2xl border border-noir-200 text-xs bg-white focus:outline-none focus:border-black"
              />

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredMenuItems.map((item) => (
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

          {/* TAB: OUTLET SETTINGS */}
          {activeTab === 'canteens' && mainOutlet && (
            <div className="bg-white rounded-3xl border border-noir-200 p-6 shadow-subtle space-y-6">
              <div className="flex items-center justify-between border-b border-noir-100 pb-4">
                <div>
                  <h2 className="text-lg font-bold text-black">Outlet Configuration</h2>
                  <p className="text-xs text-noir-500 font-mono">
                    Edit your single {siteSettings.brandName} kitchen outlet details
                  </p>
                </div>
                <button
                  onClick={() => updateOutlet(mainOutlet.id, { is_active: !mainOutlet.is_active })}
                  className={`px-3 py-1 rounded-full font-mono text-[10px] uppercase font-bold border ${
                    mainOutlet.is_active
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-300'
                      : 'bg-noir-100 text-noir-500 border-noir-300'
                  }`}
                >
                  {mainOutlet.is_active ? 'Active Outlet' : 'Paused'}
                </button>
              </div>

              <form onSubmit={handleSaveOutlet} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-mono uppercase text-noir-500">Outlet Name</label>
                    <input
                      type="text"
                      required
                      value={outletName}
                      onChange={(e) => setOutletName(e.target.value)}
                      className="w-full mt-1 p-2.5 rounded-xl border border-noir-300 text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-mono uppercase text-noir-500">Kitchen Address</label>
                    <input
                      type="text"
                      required
                      value={outletAddress}
                      onChange={(e) => setOutletAddress(e.target.value)}
                      className="w-full mt-1 p-2.5 rounded-xl border border-noir-300 text-xs"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                  <div>
                    <label className="text-xs font-mono uppercase text-noir-500">Delivery Fee (₹)</label>
                    <input
                      type="number"
                      min="0"
                      value={outletFee}
                      onChange={(e) => setOutletFee(e.target.value)}
                      className="w-full mt-1 p-2.5 rounded-xl border border-noir-300 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-mono uppercase text-noir-500">Min Order (₹)</label>
                    <input
                      type="number"
                      min="0"
                      value={outletMinOrder}
                      onChange={(e) => setOutletMinOrder(e.target.value)}
                      className="w-full mt-1 p-2.5 rounded-xl border border-noir-300 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-mono uppercase text-noir-500">Opening Time</label>
                    <input
                      type="text"
                      value={outletOpenTime}
                      onChange={(e) => setOutletOpenTime(e.target.value)}
                      className="w-full mt-1 p-2.5 rounded-xl border border-noir-300 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-mono uppercase text-noir-500">Closing Time</label>
                    <input
                      type="text"
                      value={outletCloseTime}
                      onChange={(e) => setOutletCloseTime(e.target.value)}
                      className="w-full mt-1 p-2.5 rounded-xl border border-noir-300 text-xs font-mono"
                    />
                  </div>
                </div>

                <div className="flex items-center gap-3 pt-2">
                  <button
                    type="submit"
                    className="px-6 py-2.5 rounded-full bg-black text-white text-xs font-semibold hover:bg-noir-800 transition-colors"
                  >
                    Save Outlet Settings
                  </button>
                  {outletSaved && (
                    <span className="text-xs font-mono text-emerald-600 flex items-center gap-1">
                      <Check className="w-3.5 h-3.5" /> Saved
                    </span>
                  )}
                </div>
              </form>
            </div>
          )}

          {/* TAB: COUPONS */}
          {activeTab === 'coupons' && (
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-bold text-black">Discount Coupons</h2>
                  <p className="text-xs text-noir-500 font-mono">
                    Active coupons can be applied by customers in their Food Bag
                  </p>
                </div>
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

          {/* TAB: ORDER TRACKING */}
          {activeTab === 'orders' && (
            <div className="bg-white rounded-3xl border border-noir-200 overflow-hidden shadow-subtle">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-noir-50 border-b border-noir-200 font-mono text-noir-500 uppercase text-[11px]">
                    <tr>
                      <th className="p-4">Order Ref</th>
                      <th className="p-4">Customer</th>
                      <th className="p-4">Location</th>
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
                        <td className="p-4">{o.customer_name}</td>
                        <td className="p-4 font-semibold text-black">
                          {o.delivery_address.building_name}
                        </td>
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

          {/* TAB: STOREFRONT & LOCATIONS */}
          {activeTab === 'storefront' && (
            <div className="space-y-6">
              <div className="bg-white rounded-3xl border border-noir-200 p-6 shadow-subtle space-y-5">
                <div>
                  <h2 className="text-lg font-bold text-black">Storefront Branding &amp; Copy</h2>
                  <p className="text-xs text-noir-500 font-mono">
                    Edit what customers see in the Navbar, Homepage, and Footer
                  </p>
                </div>

                <form onSubmit={handleSaveStorefront} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="text-xs font-mono uppercase text-noir-500">Brand Name</label>
                      <input
                        type="text"
                        required
                        value={brandName}
                        onChange={(e) => setBrandName(e.target.value)}
                        className="w-full mt-1 p-2.5 rounded-xl border border-noir-300 text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-mono uppercase text-noir-500">Homepage Menu Heading</label>
                      <input
                        type="text"
                        required
                        value={menuTitle}
                        onChange={(e) => setMenuTitle(e.target.value)}
                        className="w-full mt-1 p-2.5 rounded-xl border border-noir-300 text-xs"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-xs font-mono uppercase text-noir-500">Operating Hours Notice</label>
                    <input
                      type="text"
                      value={operatingHours}
                      onChange={(e) => setOperatingHours(e.target.value)}
                      className="w-full mt-1 p-2.5 rounded-xl border border-noir-300 text-xs font-mono"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-mono uppercase text-noir-500">Footer Description</label>
                    <textarea
                      rows={2}
                      value={footerTagline}
                      onChange={(e) => setFooterTagline(e.target.value)}
                      className="w-full mt-1 p-2.5 rounded-xl border border-noir-300 text-xs"
                    />
                  </div>

                  <div className="flex items-center gap-3 pt-1">
                    <button
                      type="submit"
                      className="px-6 py-2.5 rounded-full bg-black text-white text-xs font-semibold hover:bg-noir-800 transition-colors"
                    >
                      Save Storefront Changes
                    </button>
                    {storefrontSaved && (
                      <span className="text-xs font-mono text-emerald-600 flex items-center gap-1">
                        <Check className="w-3.5 h-3.5" /> Saved
                      </span>
                    )}
                  </div>
                </form>
              </div>

              <div className="bg-white rounded-3xl border border-noir-200 p-6 shadow-subtle space-y-4">
                <div>
                  <h3 className="text-base font-bold text-black">Campus Delivery Locations</h3>
                  <p className="text-xs text-noir-500 font-mono">
                    Locations available to customers in Navbar, Checkout, and Footer
                  </p>
                </div>

                <form onSubmit={handleAddDeliveryLocation} className="flex gap-2">
                  <input
                    type="text"
                    value={newLocationInput}
                    onChange={(e) => setNewLocationInput(e.target.value)}
                    placeholder="Add new campus delivery location..."
                    className="flex-1 p-2.5 rounded-xl border border-noir-300 text-xs"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-black text-white text-xs font-semibold hover:bg-noir-800 transition-colors"
                  >
                    Add
                  </button>
                </form>

                <div className="flex flex-wrap gap-2">
                  {siteSettings.deliveryLocations.map((loc) => (
                    <span
                      key={loc}
                      className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-noir-100 border border-noir-200 text-xs font-mono text-black"
                    >
                      <span>{loc}</span>
                      {siteSettings.deliveryLocations.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveDeliveryLocation(loc)}
                          title="Remove location"
                          className="text-noir-400 hover:text-red-600"
                        >
                          ×
                        </button>
                      )}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Add / Edit Menu / Combo Modal */}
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
