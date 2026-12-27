'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { DailyReport } from '@/components/admin/DailyReport';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/store/auth-context';
import { useOrders } from '@/lib/store/order-store';
import { useMenu } from '@/lib/store/menu-store';
import { OrderStatus } from '@/types/database';
import {
  formatCurrency,
  formatDate,
  getOrderStages,
  isPickupOrder,
  updateUrlParams,
} from '@/lib/utils';
import {
  readSessionState,
  usePreserveScroll,
  writeSessionState,
} from '@/lib/hooks/use-preserve-scroll';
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
  MapPin,
  Megaphone,
  Check,
  ExternalLink,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  TrendingUp,
  IndianRupee,
  ShoppingBag,
  Phone,
} from 'lucide-react';

type AdminTab = 'overview' | 'menu' | 'canteens' | 'locations' | 'coupons' | 'orders' | 'storefront';

function adminStages(pickup:boolean,status:OrderStatus,name:string) {
  const stages=getOrderStages(pickup,name);
  const current=stages.findIndex(stage=>stage.key===status);
  const result=stages.filter((stage,i)=>i===current ||
    (i===current+1 && current>=0 && (pickup || i<=3)));
  if(status==='out_for_delivery')result.push({key:'ready',label:'Return to courier queue',desc:''});
  if(status!=='delivered' && status!=='out_for_delivery')result.push({key:'cancelled',label:status==='cancelled'?'Cancelled':'Cancel order',desc:''});
  return result;
}

export default function AdminDashboard() {
  const router = useRouter();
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
    addOutlet,
    deleteOutlet,
    updateSiteSettings,
    addDeliveryLocation,
    updateDeliveryLocationFee,
    removeDeliveryLocation,
    getDeliveryFeeForLocation,
    addCoupon,
    updateCoupon,
    deleteCoupon,
    toggleCoupon,
  } = useMenu();

  const [activeTab, setActiveTabState] = useState<AdminTab>('overview');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [menuSearch, setMenuSearch] = useState('');
  const [selectedOutletId, setSelectedOutletId] = useState<string>(restaurants[0]?.id || '');
  const [adminStateReady, setAdminStateReady] = useState(false);

  const setActiveTab = (tab: AdminTab) => {
    setActiveTabState(tab);
    updateUrlParams({ tab: tab === 'overview' ? null : tab });
    writeSessionState('millet_admin_state', {
      activeTab: tab,
      sidebarOpen,
      menuSearch,
      selectedOutletId,
    });
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const validTabs: AdminTab[] = [
      'overview',
      'menu',
      'canteens',
      'locations',
      'coupons',
      'orders',
      'storefront',
    ];
    const saved = readSessionState<{
      activeTab?: AdminTab | 'announcements';
      sidebarOpen?: boolean;
      menuSearch?: string;
      selectedOutletId?: string;
    }>('millet_admin_state', {});

    if (typeof saved.sidebarOpen === 'boolean') setSidebarOpen(saved.sidebarOpen);
    if (typeof saved.menuSearch === 'string') setMenuSearch(saved.menuSearch);
    if (typeof saved.selectedOutletId === 'string' && saved.selectedOutletId) {
      setSelectedOutletId(saved.selectedOutletId);
    }

    const syncTabFromUrl = () => {
      const rawUrlTab = new URLSearchParams(window.location.search).get('tab');
      const urlTab = (rawUrlTab === 'announcements' ? 'storefront' : rawUrlTab) as AdminTab | null;
      const savedTab = saved.activeTab === 'announcements' ? 'storefront' : saved.activeTab;
      if (urlTab && validTabs.includes(urlTab)) {
        setActiveTabState(urlTab);
      } else if (savedTab && validTabs.includes(savedTab)) {
        setActiveTabState(savedTab);
        updateUrlParams({ tab: savedTab === 'overview' ? null : savedTab });
      } else {
        setActiveTabState('overview');
      }
    };
    syncTabFromUrl();
    setAdminStateReady(true);
    window.addEventListener('popstate', syncTabFromUrl);
    return () => window.removeEventListener('popstate', syncTabFromUrl);
  }, []);

  useEffect(() => {
    if (!adminStateReady) return;
    writeSessionState('millet_admin_state', {
      activeTab,
      sidebarOpen,
      menuSearch,
      selectedOutletId,
    });
  }, [adminStateReady, activeTab, sidebarOpen, menuSearch, selectedOutletId]);

  usePreserveScroll(!isLoading && !!user && user.role === 'admin' && adminStateReady);

  const [isAddingOutlet, setIsAddingOutlet] = useState(false);
  const [newOutletName, setNewOutletName] = useState('');
  const [newOutletAddress, setNewOutletAddress] = useState('');
  const [newOutletFee, setNewOutletFee] = useState('0');
  const [newOutletMinOrder, setNewOutletMinOrder] = useState('50');
  const [newLocName, setNewLocName] = useState('');
  const [newLocFee, setNewLocFee] = useState('0');
  const [newNoticeInput, setNewNoticeInput] = useState('');

  // Add / Edit Menu / Combo modal state
  const [isAddMenuOpen, setIsAddMenuOpen] = useState(false);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [itemName, setItemName] = useState('');
  const [itemDesc, setItemDesc] = useState('');
  const [itemCategory, setItemCategory] = useState<'Combo' | 'Non Veg' | 'Veg' | 'Drinks' | 'Snacks'>('Combo');
  const [itemIsVeg, setItemIsVeg] = useState(true);
  const [itemRestaurantId, setItemRestaurantId] = useState('');
  const [itemPrice, setItemPrice] = useState('');
  const [itemComparePrice, setItemComparePrice] = useState('');
  const [itemStockCount, setItemStockCount] = useState('');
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
  const activeOutlet = restaurants.find((r) => r.id === selectedOutletId) || restaurants[0];
  const mainOutlet = activeOutlet;
  const [outletName, setOutletName] = useState(activeOutlet?.name || '');
  const [outletAddress, setOutletAddress] = useState(activeOutlet?.address || '');
  const [outletFee, setOutletFee] = useState(String(Math.round((activeOutlet?.delivery_fee || 0) / 100)));
  const [outletMinOrder, setOutletMinOrder] = useState(String(Math.round((activeOutlet?.minimum_order || 0) / 100)));
  const [outletOpenTime, setOutletOpenTime] = useState(activeOutlet?.opening_time || '07:00');
  const [outletCloseTime, setOutletCloseTime] = useState(activeOutlet?.closing_time || '23:00');
  const [enforceHours,setEnforceHours] = useState(false);
  const [outletSaved, setOutletSaved] = useState(false);

  // Storefront settings form state
  const [brandName, setBrandName] = useState(siteSettings.brandName);
  const [menuTitle, setMenuTitle] = useState(siteSettings.menuTitle);
  const [footerTagline, setFooterTagline] = useState(siteSettings.footerTagline);
  const [operatingHours, setOperatingHours] = useState(siteSettings.operatingHours);
  const [courierPhone, setCourierPhone] = useState(siteSettings.courierPhone || '9447258432');
  const [courierPhoneSaved, setCourierPhoneSaved] = useState(false);
  const [storefrontSaved, setStorefrontSaved] = useState(false);

  useEffect(() => {
    if (activeOutlet) {
      setEnforceHours(!!activeOutlet.enforce_hours);
      setOutletName(activeOutlet.name);
      setOutletAddress(activeOutlet.address);
      setOutletFee(String(Math.round((activeOutlet.delivery_fee || 0) / 100)));
      setOutletMinOrder(String(Math.round((activeOutlet.minimum_order || 0) / 100)));
      setOutletOpenTime(activeOutlet.opening_time || '07:00');
      setOutletCloseTime(activeOutlet.closing_time || '23:00');
    }
  }, [activeOutlet]);

  useEffect(() => {
    setBrandName(siteSettings.brandName);
    setMenuTitle(siteSettings.menuTitle);
    setFooterTagline(siteSettings.footerTagline);
    setOperatingHours(siteSettings.operatingHours);
    setCourierPhone(siteSettings.courierPhone || '9447258432');
  }, [siteSettings]);

  const totalRevenue = orders.filter(o => o.status === 'delivered').reduce((acc, o) => acc + o.total_amount, 0);
  const totalMenuCount = restaurants.reduce((acc, r) => acc + (r.items?.length || 0), 0);

  const openAddMenuModal = () => {
    setEditingItemId(null);
    setItemName('');
    setItemDesc('');
    setItemCategory('Combo');
    setItemIsVeg(true);
    setItemRestaurantId(mainOutlet?.id || 'millet-main');
    setItemPrice('');
    setItemComparePrice('');
    setItemStockCount('');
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
    setItemRestaurantId(item.restaurant_id || mainOutlet?.id || 'millet-main');
    setItemPrice(String(Math.round(item.price / 100)));
    setItemComparePrice(item.compare_at_price ? String(Math.round(item.compare_at_price / 100)) : '');
    setItemStockCount(item.stock_count !== undefined && item.stock_count !== null ? String(item.stock_count) : '');
    setItemImageUrl(item.image_url || '');
    setIsAddMenuOpen(true);
  };

  const handleCreateMenuItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!itemName.trim() || !itemPrice) return;

    const pricePaise = Math.round(parseFloat(itemPrice) * 100);
    const comparePaise = itemComparePrice ? Math.round(parseFloat(itemComparePrice) * 100) : undefined;
    const parsedStock = itemStockCount.trim() !== '' ? Math.max(0, parseInt(itemStockCount, 10)) : null;
    const payload = {
      name: itemName.trim(),
      description: itemDesc.trim() || 'Freshly prepared wholesome millet dish.',
      category_name: itemCategory,
      price: pricePaise,
      compare_at_price: comparePaise && comparePaise > pricePaise ? comparePaise : undefined,
      stock_count: parsedStock,
      is_available: parsedStock === 0 ? false : true,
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
        restaurant_id: itemRestaurantId || mainOutlet?.id || 'millet-main',
        ...payload,
      });
    }

    setIsAddMenuOpen(false);
    setEditingItemId(null);
    setItemName('');
    setItemDesc('');
    setItemPrice('');
    setItemComparePrice('');
    setItemStockCount('');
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

  const handleSaveOutlet = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mainOutlet) return;
    setOutletSaved(false);
    const saved = await updateOutlet(mainOutlet.id, {
      name: outletName.trim() || mainOutlet.name,
      address: outletAddress.trim() || mainOutlet.address,
      delivery_fee: Math.round((parseFloat(outletFee) || 0) * 100),
      minimum_order: Math.round((parseFloat(outletMinOrder) || 0) * 100),
      enforce_hours: enforceHours,
      opening_time: outletOpenTime.trim() || mainOutlet.opening_time,
      closing_time: outletCloseTime.trim() || mainOutlet.closing_time,
    });
    if (!saved) return;
    setOutletSaved(true);
    setTimeout(() => setOutletSaved(false), 2000);
  };

  const handleSaveStorefront = async (e: React.FormEvent) => {
    e.preventDefault();
    setStorefrontSaved(false);
    const saved = await updateSiteSettings({
      brandName: brandName.trim() || 'MILLET CAFE',
      menuTitle: menuTitle.trim() || 'Food Menu',
      footerTagline: footerTagline.trim(),
      operatingHours: operatingHours.trim(),
      courierPhone: courierPhone.trim() || '9447258432',
    });
    if (!saved) return;
    setStorefrontSaved(true);
    setTimeout(() => setStorefrontSaved(false), 2000);
  };

  const handleSaveCourierPhone = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = courierPhone.trim() || '9447258432';
    setCourierPhone(cleaned);
    setCourierPhoneSaved(false);
    const saved = await updateSiteSettings({ courierPhone: cleaned });
    if (!saved) return;
    setCourierPhoneSaved(true);
    setTimeout(() => setCourierPhoneSaved(false), 2000);
  };

  useEffect(() => {
    if (!isLoading && (!user || user.role !== 'admin')) {
      const current =
        typeof window !== 'undefined'
          ? window.location.pathname + window.location.search
          : '/admin/dashboard';
      router.replace(`/auth/login?redirect=${encodeURIComponent(current)}`);
    }
  }, [isLoading, user, router]);

  if (isLoading || !user || user.role !== 'admin') {
    return (
      <div className="max-w-xl mx-auto py-24 px-4 text-center space-y-4">
        <Loader2 className="w-6 h-6 animate-spin mx-auto text-noir-400" />
      </div>
    );
  }

  const navItems: { id: AdminTab; label: string; icon: React.ReactNode; count?: number }[] = [
    { id: 'overview', label: 'Dashboard', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'menu', label: 'Menu & Combos', icon: <UtensilsCrossed className="w-4 h-4" />, count: totalMenuCount },
    { id: 'canteens', label: 'Outlet Settings', icon: <Store className="w-4 h-4" />, count: restaurants.length },
    { id: 'locations', label: 'Delivery Locations', icon: <MapPin className="w-4 h-4" />, count: siteSettings.deliveryLocations.length },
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

  return (
    <div className="min-h-[calc(100vh-5rem)] bg-[#FAF8F3] flex transition-colors">
      {/* Left Sidebar (Desktop Collapsible Rail) */}
      <aside
        className={`${sidebarOpen ? 'w-56 p-4' : 'w-16 p-2.5 items-center'
          } hidden md:flex shrink-0 bg-[#1A1714] text-white flex-col border-r border-[#2E2923] transition-all duration-200`}
      >
        {/* Vertical Nav */}
        <nav className="space-y-1 w-full">
          {navItems.map((nav) => {
            const isActive = activeTab === nav.id;
            return (
              <button
                key={nav.id}
                onClick={() => setActiveTab(nav.id)}
                title={!sidebarOpen ? nav.label : undefined}
                className={`w-full flex items-center ${sidebarOpen ? 'justify-between px-3' : 'justify-center px-0'
                  } py-2.5 rounded-xl text-xs font-medium transition-all ${isActive
                    ? 'bg-[#F5C443] text-[#1A1714] font-semibold'
                    : 'text-white/70 hover:text-white hover:bg-white/10'
                  }`}
              >
                <span className="flex items-center gap-3">
                  {nav.icon}
                  {sidebarOpen && <span>{nav.label}</span>}
                </span>
                {sidebarOpen && typeof nav.count === 'number' && (
                  <span
                    className={`font-mono text-[10px] px-1.5 py-0.5 rounded-md ${isActive ? 'bg-black/15 text-[#1A1714]' : 'bg-white/10 text-white/80'
                      }`}
                  >
                    {nav.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Minimal Top Utility Bar */}
        <header className="h-12 px-4 sm:px-6 bg-white border-b border-[#E8E2D5] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setSidebarOpen((prev) => !prev)}
              aria-label={sidebarOpen ? 'Collapse sidebar' : 'Expand sidebar'}
              title={sidebarOpen ? 'Collapse sidebar' : 'Expand sidebar'}
              className="hidden md:inline-flex p-1.5 rounded-lg text-[#6B655D] hover:text-[#1A1714] hover:bg-[#F2EFE7] transition-colors"
            >
              {sidebarOpen ? (
                <PanelLeftClose className="w-4 h-4" />
              ) : (
                <PanelLeftOpen className="w-4 h-4" />
              )}
            </button>
            <span className="text-xs font-semibold text-[#1A1714]">
              {navItems.find((n) => n.id === activeTab)?.label}
            </span>
          </div>
        </header>

        {/* Mobile Tab Switcher */}
        <nav
          aria-label="Admin sections"
          className="md:hidden flex items-center gap-2 overflow-x-auto scrollbar-none px-4 py-2.5 bg-white border-b border-[#E8E2D5]"
        >
          {navItems.map((nav) => {
            const isActive = activeTab === nav.id;
            return (
              <button
                key={nav.id}
                onClick={() => setActiveTab(nav.id)}
                className={`shrink-0 whitespace-nowrap inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold transition-colors ${isActive
                    ? 'bg-[#F5C443] text-[#1A1714]'
                    : 'bg-[#F2EFE7] text-[#5E5850] hover:bg-[#E8E2D5]'
                  }`}
              >
                {nav.icon}
                <span>{nav.label}</span>
                {typeof nav.count === 'number' && (
                  <span
                    className={`font-mono text-[10px] px-1.5 py-0.5 rounded-full ${isActive ? 'bg-black/15 text-[#1A1714]' : 'bg-white text-[#1A1714]'
                      }`}
                  >
                    {nav.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Dashboard Body */}
        <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl w-full mx-auto">
          {/* OVERVIEW TAB */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              {/* Top 4 KPI Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
                <div className="bg-white rounded-2xl border border-[#E8E2D5] p-5 shadow-2xs space-y-1">
                  <p className="text-xs font-mono uppercase text-noir-500">Completed order value</p>
                  <p className="text-2xl font-extrabold font-mono text-black dark:text-white">
                    {formatCurrency(totalRevenue)}
                  </p>
                  <p className="text-[11px] text-emerald-600 font-mono">All campus blocks</p>
                </div>

                <div className="bg-white rounded-2xl border border-[#E8E2D5] p-5 shadow-2xs space-y-1">
                  <p className="text-xs font-mono uppercase text-noir-500">Campus Outlets</p>
                  <p className="text-2xl font-extrabold font-mono text-black dark:text-white">
                    {restaurants.length}
                  </p>
                  <p className="text-[11px] text-noir-500 font-mono">{siteSettings.brandName} Kitchen</p>
                </div>

                <div className="bg-white rounded-2xl border border-[#E8E2D5] p-5 shadow-2xs space-y-1">
                  <p className="text-xs font-mono uppercase text-noir-500">In Transit Orders</p>
                  <p className="text-2xl font-extrabold font-mono text-black dark:text-white">
                    {orders.filter((o) => o.status === 'out_for_delivery').length}
                  </p>
                  <p className="text-[11px] text-noir-500 font-mono">Active on delivery route</p>
                </div>

                <div className="bg-white rounded-2xl border border-[#E8E2D5] p-5 shadow-2xs space-y-1">
                  <p className="text-xs font-mono uppercase text-noir-500">Total Orders</p>
                  <p className="text-2xl font-extrabold font-mono text-black dark:text-white">
                    {orders.length}
                  </p>
                  <p className="text-[11px] text-emerald-600 font-mono">Live order tracking</p>
                </div>
              </div>

              <DailyReport outlets={restaurants} />
              {/* Recent Orders + Quick Controls */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-white dark:bg-[#121216] p-6 rounded-3xl border border-noir-200/70 dark:border-noir-800 shadow-2xs space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="font-bold text-sm text-black dark:text-white">Recent Orders</h3>
                    <button
                      onClick={() => setActiveTab('orders')}
                      className="text-xs font-mono text-noir-500 hover:text-black dark:hover:text-white"
                    >
                      Manage all →
                    </button>
                  </div>
                  <div className="divide-y divide-noir-100 dark:divide-noir-800">
                    {orders.slice(0, 5).map((o) => {
                      const isCompleted = o.status === 'delivered';
                      const pickup = isPickupOrder(o);
                      return (
                        <Link
                          key={o.id}
                          href={`/orders/${o.order_number}`}
                          className="py-2.5 flex items-center justify-between text-xs hover:opacity-80 transition-opacity"
                        >
                          <div>
                            <div className="flex items-center gap-1.5">
                              {isCompleted && (
                                <span
                                  title={pickup ? 'Picked up successfully' : 'Delivered successfully'}
                                  className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-emerald-600 text-white shrink-0"
                                >
                                  <Check className="w-2.5 h-2.5 stroke-[3]" />
                                </span>
                              )}
                              <span className="font-mono font-bold text-black dark:text-white">#{o.order_number}</span>
                            </div>
                            <p className="text-noir-500">
                              {o.customer_name} • {o.delivery_address.building_name}
                            </p>
                          </div>
                          <div className="text-right">
                            <span className="font-mono font-bold text-black dark:text-white">{formatCurrency(o.total_amount)}</span>
                            <p
                              className={`text-[10px] uppercase font-mono ${
                                isCompleted ? 'text-emerald-600 font-bold' : 'text-noir-400'
                              }`}
                            >
                              {isCompleted && pickup ? 'picked up' : o.status}
                            </p>
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                </div>

                <div className="bg-white p-6 rounded-3xl border border-[#E8E2D5] shadow-2xs space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="font-bold text-sm text-[#1A1714]">Quick Controls</h3>
                    <span className="text-[11px] font-mono text-[#6B655D]">Quick Access</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <button
                      onClick={() => {
                        setActiveTab('menu');
                        openAddMenuModal();
                      }}
                      className="p-4 rounded-2xl border border-[#E8E2D5] hover:border-[#F5C443] hover:bg-[#FAF8F3] text-left space-y-1 transition-colors"
                    >
                      <p className="font-bold text-[#1A1714]">+ Add Menu / Combo</p>
                      <p className="text-[11px] text-[#6B655D]">Create dish or discounted combo</p>
                    </button>
                    <button
                      onClick={() => {
                        setActiveTab('coupons');
                        openAddCouponModal();
                      }}
                      className="p-4 rounded-2xl border border-[#E8E2D5] hover:border-[#F5C443] hover:bg-[#FAF8F3] text-left space-y-1 transition-colors"
                    >
                      <p className="font-bold text-[#1A1714]">+ Issue Coupon</p>
                      <p className="text-[11px] text-[#6B655D]">Create flat or % discount code</p>
                    </button>
                    <button
                      onClick={() => setActiveTab('locations')}
                      className="p-4 rounded-2xl border border-[#E8E2D5] hover:border-[#F5C443] hover:bg-[#FAF8F3] text-left space-y-1 transition-colors"
                    >
                      <p className="font-bold text-[#1A1714]">Delivery Locations</p>
                      <p className="text-[11px] text-[#6B655D]">Add places &amp; per-location charges</p>
                    </button>
                    <button
                      onClick={() => setActiveTab('canteens')}
                      className="p-4 rounded-2xl border border-[#E8E2D5] hover:border-[#F5C443] hover:bg-[#FAF8F3] text-left space-y-1 transition-colors"
                    >
                      <p className="font-bold text-[#1A1714]">Outlet Settings</p>
                      <p className="text-[11px] text-[#6B655D]">Hours, fees, pause or add outlets</p>
                    </button>
                    <button
                      onClick={() => setActiveTab('storefront')}
                      className="p-4 rounded-2xl border border-[#E8E2D5] hover:border-[#F5C443] hover:bg-[#FAF8F3] text-left space-y-1 transition-colors"
                    >
                      <p className="font-bold text-[#1A1714]">Edit Storefront</p>
                      <p className="text-[11px] text-[#6B655D]">Brand name, running ticker &amp; footer</p>
                    </button>
                    <button
                      onClick={() => setActiveTab('orders')}
                      className="p-4 rounded-2xl border border-[#E8E2D5] hover:border-[#F5C443] hover:bg-[#FAF8F3] text-left space-y-1 transition-colors"
                    >
                      <p className="font-bold text-[#1A1714]">Update Tracking</p>
                      <p className="text-[11px] text-[#6B655D]">Edit live status for any order</p>
                    </button>
                    <Link
                      href="/restaurant/dashboard"
                      className="p-4 rounded-2xl border border-[#E8E2D5] hover:border-[#F5C443] hover:bg-[#FAF8F3] text-left space-y-1 transition-colors block"
                    >
                      <p className="font-bold text-[#1A1714] flex items-center justify-between">
                        <span>Kitchen Portal</span>
                        <ExternalLink className="w-3.5 h-3.5 text-[#6B655D]" />
                      </p>
                      <p className="text-[11px] text-[#6B655D]">Manage active kitchen tickets</p>
                    </Link>
                    <Link
                      href="/delivery/dashboard"
                      className="p-4 rounded-2xl border border-[#E8E2D5] hover:border-[#F5C443] hover:bg-[#FAF8F3] text-left space-y-1 transition-colors block"
                    >
                      <p className="font-bold text-[#1A1714] flex items-center justify-between">
                        <span>Courier Portal</span>
                        <ExternalLink className="w-3.5 h-3.5 text-[#6B655D]" />
                      </p>
                      <p className="text-[11px] text-[#6B655D]">View delivery runner dispatch queue</p>
                    </Link>
                    <Link
                      href="/"
                      className="p-4 rounded-2xl border border-[#E8E2D5] hover:border-[#F5C443] hover:bg-[#FAF8F3] text-left space-y-1 transition-colors block"
                    >
                      <p className="font-bold text-[#1A1714] flex items-center justify-between">
                        <span>View Live Store</span>
                        <ExternalLink className="w-3.5 h-3.5 text-[#6B655D]" />
                      </p>
                      <p className="text-[11px] text-[#6B655D]">Preview customer menu &amp; offers</p>
                    </Link>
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
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded-full bg-noir-100 border border-noir-200 text-noir-700">
                            {item.category_name || 'Menu'}
                          </span>
                          {item.stock_count !== undefined && item.stock_count !== null && (
                            <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded-full bg-noir-100 border border-noir-200 text-noir-700">
                              {item.stock_count} left
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() => updateMenuItem(item.id, { is_available: !item.is_available })}
                            className={`text-[10px] font-mono uppercase px-2 py-0.5 rounded-full border ${item.is_available !== false
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-rose-50 text-rose-700 border-rose-200'
                              }`}
                          >
                            {item.is_available !== false ? 'Available' : 'Sold Out'}
                          </button>
                          <button
                            onClick={() => openEditMenuModal(item)}
                            title="Edit item"
                            className="p-1 text-noir-400 hover:text-black transition-colors"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => {
                              if (window.confirm(`Delete "${item.name}" from the menu?`)) {
                                deleteMenuItem(item.id);
                              }
                            }}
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

                    <div className="pt-2 border-t border-noir-100 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-sm text-black">{formatCurrency(item.price)}</span>
                        {item.compare_at_price && item.compare_at_price > item.price && (
                          <span className="font-mono text-xs text-noir-400 line-through">
                            {formatCurrency(item.compare_at_price)}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="flex items-center rounded-full border border-noir-200 bg-noir-50 px-1.5 py-0.5 text-[10px] font-mono">
                          <button
                            type="button"
                            title="Decrease stock count"
                            onClick={() => {
                              const current = item.stock_count ?? 1;
                              const next = Math.max(0, current - 1);
                              updateMenuItem(item.id, {
                                stock_count: next,
                                is_available: next > 0,
                              });
                            }}
                            className="px-1.5 text-noir-600 hover:text-black"
                          >
                            -
                          </button>
                          <input
                            type="number"
                            min="0"
                            aria-label={`Stock count for ${item.name}`}
                            placeholder="∞"
                            value={item.stock_count ?? ''}
                            onChange={(e) => {
                              const raw = e.target.value.trim();
                              if (raw === '') {
                                updateMenuItem(item.id, { stock_count: null, is_available: true });
                              } else {
                                const next = Math.max(0, parseInt(raw, 10) || 0);
                                updateMenuItem(item.id, {
                                  stock_count: next,
                                  is_available: next > 0,
                                });
                              }
                            }}
                            className="w-9 bg-transparent text-center text-[10px] font-mono text-black focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                          />
                          <button
                            type="button"
                            title="Increase stock count"
                            onClick={() => {
                              const current = item.stock_count ?? 0;
                              const next = current + 1;
                              updateMenuItem(item.id, {
                                stock_count: next,
                                is_available: true,
                              });
                            }}
                            className="px-1.5 text-noir-600 hover:text-black"
                          >
                            +
                          </button>
                        </div>
                        <span className="text-[10px] font-mono text-noir-400">
                          {item.is_veg ? 'VEG' : 'NON-VEG'}
                        </span>
                      </div>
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
                    Manage your {siteSettings.brandName} kitchen outlets ({restaurants.length})
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsAddingOutlet((prev) => !prev)}
                    className="px-3 py-1.5 rounded-full bg-black text-white text-[10px] font-semibold hover:bg-noir-800 transition-colors"
                  >
                    {isAddingOutlet ? 'Cancel' : '+ Add Outlet'}
                  </button>
                  <button
                    onClick={() => updateOutlet(mainOutlet.id, { is_active: !mainOutlet.is_active })}
                    className={`px-3 py-1 rounded-full font-mono text-[10px] uppercase font-bold border ${mainOutlet.is_active
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-300'
                      : 'bg-noir-100 text-noir-500 border-noir-300'
                      }`}
                  >
                    {mainOutlet.is_active ? 'Active Outlet' : 'Paused'}
                  </button>
                </div>
              </div>

              {isAddingOutlet && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!newOutletName.trim() || !newOutletAddress.trim()) return;
                    addOutlet({
                      name: newOutletName.trim(),
                      address: newOutletAddress.trim(),
                      delivery_fee: Math.round(Number(newOutletFee || 0) * 100),
                      minimum_order: Math.round(Number(newOutletMinOrder || 0) * 100),
                    });
                    setNewOutletName('');
                    setNewOutletAddress('');
                    setNewOutletFee('0');
                    setNewOutletMinOrder('50');
                    setIsAddingOutlet(false);
                  }}
                  className="p-4 rounded-2xl border border-noir-200 bg-noir-50 space-y-3"
                >
                  <h3 className="text-xs font-bold text-black uppercase font-mono">Add New Store / Outlet</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      type="text"
                      required
                      placeholder="Outlet Name (e.g. MILLET CAFE - North)"
                      value={newOutletName}
                      onChange={(e) => setNewOutletName(e.target.value)}
                      className="p-2.5 rounded-xl border border-noir-300 text-xs bg-white"
                    />
                    <input
                      type="text"
                      required
                      placeholder="Kitchen Address (e.g. North Campus Hub)"
                      value={newOutletAddress}
                      onChange={(e) => setNewOutletAddress(e.target.value)}
                      className="p-2.5 rounded-xl border border-noir-300 text-xs bg-white"
                    />
                    <input
                      type="number"
                      min="0"
                      placeholder="Delivery Fee (₹)"
                      value={newOutletFee}
                      onChange={(e) => setNewOutletFee(e.target.value)}
                      className="p-2.5 rounded-xl border border-noir-300 text-xs bg-white"
                    />
                    <input
                      type="number"
                      min="0"
                      placeholder="Min Order (₹)"
                      value={newOutletMinOrder}
                      onChange={(e) => setNewOutletMinOrder(e.target.value)}
                      className="p-2.5 rounded-xl border border-noir-300 text-xs bg-white"
                    />
                  </div>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-full bg-black text-white text-xs font-semibold hover:bg-noir-800 transition-colors"
                  >
                    Create Outlet
                  </button>
                </form>
              )}

              {restaurants.length > 1 && (
                <div className="space-y-2">
                  <h3 className="text-xs font-mono uppercase text-noir-500">All Outlets</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {restaurants.map((outlet) => (
                      <div
                        key={outlet.id}
                        onClick={() => setSelectedOutletId(outlet.id)}
                        className={`flex items-center justify-between p-3 rounded-2xl border cursor-pointer transition-colors ${
                          outlet.id === activeOutlet?.id
                            ? 'border-[#F5C443] bg-[#FAF8F3]'
                            : 'border-noir-200 bg-noir-50 hover:border-noir-300'
                        }`}
                      >
                        <div>
                          <p className="text-xs font-bold text-black">{outlet.name}</p>
                          <p className="text-[11px] text-noir-500">{outlet.address}</p>
                        </div>
                        <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            onClick={() => updateOutlet(outlet.id, { is_active: !outlet.is_active })}
                            className={`px-2.5 py-1 rounded-full text-[10px] font-mono uppercase border ${outlet.is_active
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-300'
                              : 'bg-noir-100 text-noir-500 border-noir-300'
                              }`}
                          >
                            {outlet.is_active ? 'Active' : 'Paused'}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (window.confirm(`Remove outlet "${outlet.name}"?`)) {
                                deleteOutlet(outlet.id);
                              }
                            }}
                            className="px-2.5 py-1 rounded-full text-[10px] font-mono uppercase border border-red-200 text-red-600 hover:bg-red-50"
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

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

                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={enforceHours} onChange={e=>setEnforceHours(e.target.checked)} />
                  Accept orders only during these hours (equal times mean all day)
                </label>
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
                    <label className="text-xs font-mono uppercase text-noir-500">Opening time (IST)</label>
                    <input
                      type="time" required
                      value={outletOpenTime.slice(0,5)}
                      onChange={(e) => setOutletOpenTime(e.target.value)}
                      className="w-full mt-1 p-2.5 rounded-xl border border-noir-300 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-mono uppercase text-noir-500">Closing time (IST)</label>
                    <input
                      type="time" required
                      value={outletCloseTime.slice(0,5)}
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
                            className={`text-[10px] font-mono uppercase px-2.5 py-0.5 rounded-full border ${c.is_active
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
                            onClick={() => {
                              if (window.confirm(`Delete coupon "${c.code}"?`)) {
                                deleteCoupon(c.id);
                              }
                            }}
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
            <div className="space-y-4">
              {/* Courier / Delivery Person Contact Bar */}
              <form
                onSubmit={handleSaveCourierPhone}
                className="bg-white rounded-2xl border border-[#E8E2D5] p-4 shadow-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-[#FAF8F3] border border-[#E8E2D5] flex items-center justify-center shrink-0 text-[#1A1714]">
                    <Phone className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#1A1714]">Delivery Person Contact Number</p>
                    <p className="text-[11px] text-[#5E5850]">
                      Shown to customers on their live delivery tracking page
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <input
                    type="tel"
                    required
                    aria-label="Delivery person contact number"
                    value={courierPhone}
                    onChange={(e) => setCourierPhone(e.target.value)}
                    placeholder="e.g. 9447258432"
                    className="px-3 py-2 rounded-xl border border-[#E8E2D5] bg-[#FAF8F3] focus:bg-white text-xs font-mono text-[#1A1714] w-40"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-full bg-[#F5C443] text-[#1A1714] hover:bg-[#EAB32E] text-xs font-semibold transition-colors whitespace-nowrap"
                  >
                    Save Number
                  </button>
                  {courierPhoneSaved && (
                    <span className="text-xs font-mono text-emerald-600 flex items-center gap-1">
                      <Check className="w-3.5 h-3.5" /> Saved
                    </span>
                  )}
                </div>
              </form>

              {/* Mobile Order Cards */}
              <div className="md:hidden space-y-3">
                {orders.map((o) => {
                  const pickup = isPickupOrder(o);
                  const isCompleted = o.status === 'delivered';
                  const rowStages = adminStages(pickup, o.status, o.restaurant_name);
                  const selectValue =
                    pickup && o.status === 'out_for_delivery' ? 'ready' : o.status;
                  return (
                    <div
                      key={o.id}
                      className={`rounded-2xl border p-4 space-y-3 shadow-subtle ${
                        isCompleted
                          ? 'bg-emerald-50/40 border-emerald-200'
                          : 'bg-white border-noir-200'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="inline-flex items-center gap-1.5 font-mono font-bold text-sm text-black">
                            {isCompleted && (
                              <span className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-emerald-600 text-white shrink-0">
                                <Check className="w-2.5 h-2.5 stroke-[3]" />
                              </span>
                            )}
                            <span>{o.order_number}</span>
                          </div>
                          <p className="text-xs font-medium text-[#1A1714] mt-0.5 truncate">
                            {o.customer_name}
                          </p>
                          <p className="text-[11px] text-[#5E5850]">
                            {pickup ? 'Pick up from Restaurant (Pickup)' : o.delivery_address.building_name}
                          </p>
                        </div>
                        <span className="font-mono font-bold text-sm text-black shrink-0">
                          {formatCurrency(o.total_amount)}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-noir-100">
                        <select
                          aria-label={`Tracking stage for ${o.order_number}`}
                          value={selectValue}
                          onChange={(e) => updateOrderStatus(o.id, e.target.value as OrderStatus)}
                          className={`flex-1 min-w-[160px] p-2 rounded-xl border text-xs font-mono ${
                            isCompleted
                              ? 'border-emerald-500 bg-emerald-50 text-emerald-800 font-semibold'
                              : 'border-noir-300 bg-white'
                          }`}
                        >
                          {rowStages.map((s) => (
                            <option key={s.key} value={s.key}>
                              {s.label}
                            </option>
                          ))}
                        </select>
                        <Link
                          href={`/orders/${o.order_number}`}
                          className="inline-flex items-center gap-1 px-3 py-2 rounded-full bg-black text-white text-xs font-semibold hover:bg-noir-800 transition-colors shrink-0"
                        >
                          <span>Track</span>
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        </Link>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop / Tablet Table */}
              <div className="hidden md:block bg-white rounded-3xl border border-noir-200 overflow-hidden shadow-subtle">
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
                    {orders.map((o) => {
                      const pickup = isPickupOrder(o);
                      const isCompleted = o.status === 'delivered';
                      const rowStages = adminStages(pickup, o.status, o.restaurant_name);
                      const selectValue =
                        pickup && o.status === 'out_for_delivery' ? 'ready' : o.status;
                      return (
                        <tr
                          key={o.id}
                          className={
                            isCompleted
                              ? 'bg-emerald-50/40 hover:bg-emerald-50/70'
                              : 'hover:bg-noir-50/50'
                          }
                        >
                          <td className="p-4 font-mono font-bold text-black">
                            <div className="inline-flex items-center gap-2">
                              {isCompleted && (
                                <span
                                  title={pickup ? 'Picked up successfully' : 'Delivered successfully'}
                                  className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-emerald-600 text-white shrink-0"
                                >
                                  <Check className="w-3 h-3 stroke-[3]" />
                                </span>
                              )}
                              <span>{o.order_number}</span>
                            </div>
                          </td>
                          <td className="p-4">{o.customer_name}</td>
                          <td className="p-4 font-semibold text-black">
                            {pickup ? (
                              <span className="inline-flex items-center gap-1.5">
                                <span>Pick up from Restaurant</span>
                                <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded-full bg-[#F5C443]/25 text-[#1A1714]">
                                  Pickup
                                </span>
                              </span>
                            ) : (
                              o.delivery_address.building_name
                            )}
                          </td>
                          <td className="p-4 font-mono font-bold">{formatCurrency(o.total_amount)}</td>
                          <td className="p-4">
                            <div className="inline-flex items-center gap-2">
                              <select
                                value={selectValue}
                                onChange={(e) => updateOrderStatus(o.id, e.target.value as OrderStatus)}
                                className={`p-1.5 rounded-lg border text-[11px] font-mono ${
                                  isCompleted
                                    ? 'border-emerald-500 bg-emerald-50 text-emerald-800 font-semibold'
                                    : 'border-noir-300 bg-white'
                                }`}
                              >
                                {rowStages.map((s) => (
                                  <option key={s.key} value={s.key}>
                                    {s.label}
                                  </option>
                                ))}
                              </select>
                              {isCompleted && (
                                <span
                                  title={pickup ? 'Picked up successfully' : 'Delivered successfully'}
                                  className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-emerald-600 text-white shrink-0"
                                >
                                  <Check className="w-3 h-3 stroke-[3]" />
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="p-4 text-noir-400 font-mono">{formatDate(o.created_at)}</td>
                          <td className="p-4">
                            <Link
                              href={`/orders/${o.order_number}`}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-black text-white text-[11px] font-semibold hover:bg-noir-800 transition-colors"
                            >
                              <span>Track</span>
                              <ArrowUpRight className="w-3 h-3" />
                            </Link>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB: DELIVERY LOCATIONS */}
          {activeTab === 'locations' && (
            <div className="space-y-6">
              <div className="bg-white rounded-3xl border border-[#E8E2D5] p-6 shadow-subtle space-y-5">
                <div>
                  <h2 className="text-lg font-bold text-[#1A1714]">Delivery Locations &amp; Charges</h2>
                  <p className="text-xs text-[#6B655D] font-mono">
                    Add or remove campus delivery locations and set custom delivery charges per location
                  </p>
                </div>

                {/* Add New Location Form */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!newLocName.trim()) return;
                    const feePaise = Math.max(0, Math.round(Number(newLocFee || 0) * 100));
                    addDeliveryLocation(newLocName.trim(), feePaise);
                    setNewLocName('');
                    setNewLocFee('0');
                  }}
                  className="p-4 rounded-2xl bg-[#FAF8F3] border border-[#E8E2D5] grid grid-cols-1 sm:grid-cols-3 gap-3 items-end"
                >
                  <div>
                    <label className="text-[11px] font-mono uppercase text-[#6B655D]">Location Name</label>
                    <input
                      type="text"
                      required
                      value={newLocName}
                      onChange={(e) => setNewLocName(e.target.value)}
                      placeholder="e.g. Library Block"
                      className="w-full mt-1 p-2.5 rounded-xl border border-[#E8E2D5] bg-white text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-mono uppercase text-[#6B655D]">Delivery Charge (₹)</label>
                    <input
                      type="number"
                      min="0"
                      value={newLocFee}
                      onChange={(e) => setNewLocFee(e.target.value)}
                      placeholder="0 for Free"
                      className="w-full mt-1 p-2.5 rounded-xl border border-[#E8E2D5] bg-white text-xs font-mono"
                    />
                  </div>
                  <button
                    type="submit"
                    className="py-2.5 px-5 rounded-full bg-[#F5C443] text-[#1A1714] hover:bg-[#EAB32E] text-xs font-semibold transition-colors flex items-center justify-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Location</span>
                  </button>
                </form>

                {/* Active Locations List */}
                <div className="space-y-2.5">
                  <h3 className="text-xs font-mono uppercase text-[#6B655D]">
                    Configured Locations ({siteSettings.deliveryLocations.length})
                  </h3>

                  {siteSettings.deliveryLocations.length === 0 ? (
                    <p className="text-xs text-[#6B655D] py-6 text-center bg-[#FAF8F3] rounded-2xl border border-[#E8E2D5]">
                      No delivery locations added yet.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {siteSettings.deliveryLocations.map((loc) => {
                        const defaultOutletFee = activeOutlet?.delivery_fee ?? 0;
                        const feePaise = getDeliveryFeeForLocation(loc, defaultOutletFee);
                        const feeRupees = Math.round(feePaise / 100);
                        return (
                          <div
                            key={loc}
                            className="p-4 rounded-2xl border border-[#E8E2D5] bg-[#FAF8F3] flex items-center justify-between gap-3"
                          >
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-bold text-[#1A1714] truncate">{loc}</p>
                              <p className="text-[11px] font-mono text-[#6B655D] mt-0.5">
                                {feePaise === 0 ? 'Free Delivery' : `Charge: ₹${feeRupees}`}
                              </p>
                            </div>

                            <div className="flex items-center gap-2">
                              <div className="flex items-center gap-1 bg-white border border-[#E8E2D5] rounded-xl px-2.5 py-1.5">
                                <span className="text-[11px] font-mono text-[#6B655D]">₹</span>
                                <input
                                  type="number"
                                  min="0"
                                  aria-label={`Delivery fee for ${loc}`}
                                  value={feeRupees}
                                  onChange={(e) => {
                                    const nextFee = Math.max(0, Math.round(Number(e.target.value || 0) * 100));
                                    updateDeliveryLocationFee(loc, nextFee);
                                  }}
                                  className="w-12 text-xs font-mono text-[#1A1714] bg-transparent focus:outline-none text-right"
                                />
                              </div>

                              <button
                                type="button"
                                onClick={() => {
                                  if (window.confirm(`Remove delivery location "${loc}"?`)) {
                                    removeDeliveryLocation(loc);
                                  }
                                }}
                                title={`Remove ${loc}`}
                                className="p-2 rounded-full border border-rose-200 text-rose-600 hover:bg-rose-50 transition-colors"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB: STOREFRONT & RUNNING TICKER */}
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

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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
                      <label className="text-xs font-mono uppercase text-noir-500">
                        Delivery Person Contact Number
                      </label>
                      <input
                        type="tel"
                        required
                        value={courierPhone}
                        onChange={(e) => setCourierPhone(e.target.value)}
                        placeholder="9447258432"
                        className="w-full mt-1 p-2.5 rounded-xl border border-noir-300 text-xs font-mono"
                      />
                    </div>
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

              {/* Running Ticker / Notification Banner inside Storefront */}
              <div className="bg-white rounded-3xl border border-[#E8E2D5] p-6 shadow-subtle space-y-5">
                <div className="flex items-start gap-3">
                  <div className="p-2.5 rounded-2xl bg-[#FAF8F3] border border-[#E8E2D5] text-[#1A1714]">
                    <Megaphone className="w-4 h-4" />
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-[#1A1714]">Running Notification Banner</h2>
                    <p className="text-xs text-[#6B655D] font-mono">
                      Post, edit, or remove scrolling offer &amp; announcement messages shown to customers on the main menu
                    </p>
                  </div>
                </div>

                {/* Post New Message Form */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const msg = newNoticeInput.trim();
                    if (!msg) return;
                    const current =
                      siteSettings.announcementMessages ||
                      (siteSettings.announcementText?.trim() ? [siteSettings.announcementText.trim()] : []);
                    const nextMessages = [msg, ...current];
                    updateSiteSettings({
                      announcementMessages: nextMessages,
                      announcementText: nextMessages.join(' • '),
                    });
                    setNewNoticeInput('');
                  }}
                  className="flex flex-col sm:flex-row gap-3 bg-[#FAF8F3] p-4 rounded-2xl border border-[#E8E2D5]"
                >
                  <input
                    type="text"
                    required
                    value={newNoticeInput}
                    onChange={(e) => setNewNoticeInput(e.target.value)}
                    placeholder="Write an offer or message (e.g. 20% off on Cold Brews until 6 PM!)..."
                    className="flex-1 p-2.5 rounded-xl border border-[#E8E2D5] bg-white text-xs"
                  />
                  <button
                    type="submit"
                    className="px-5 py-2.5 rounded-full bg-[#F5C443] text-[#1A1714] hover:bg-[#EAB32E] text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Post Message</span>
                  </button>
                </form>

                {/* Active Messages List */}
                {(() => {
                  const activeMsgs =
                    siteSettings.announcementMessages ||
                    (siteSettings.announcementText?.trim() ? [siteSettings.announcementText.trim()] : []);

                  return (
                    <div className="space-y-2.5">
                      <h3 className="text-xs font-mono uppercase text-[#6B655D]">
                        Live Running Messages ({activeMsgs.length})
                      </h3>
                      {activeMsgs.length === 0 ? (
                        <p className="text-xs text-[#6B655D] py-6 text-center bg-[#FAF8F3] rounded-2xl border border-[#E8E2D5]">
                          No custom messages posted. Active coupons (if any) will still show automatically.
                        </p>
                      ) : (
                        <div className="space-y-2">
                          {activeMsgs.map((msg, idx) => (
                            <div
                              key={idx}
                              className="p-3.5 rounded-2xl border border-[#E8E2D5] bg-[#FAF8F3] flex items-center justify-between gap-3"
                            >
                              <input
                                type="text"
                                value={msg}
                                aria-label={`Ticker message ${idx + 1}`}
                                onChange={(e) => {
                                  const next = activeMsgs.map((m, i) => (i === idx ? e.target.value : m));
                                  updateSiteSettings({
                                    announcementMessages: next,
                                    announcementText: next.join(' • '),
                                  });
                                }}
                                className="flex-1 bg-white border border-[#E8E2D5] rounded-xl px-3 py-2 text-xs text-[#1A1714]"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  const next = activeMsgs.filter((_, i) => i !== idx);
                                  updateSiteSettings({
                                    announcementMessages: next,
                                    announcementText: next.join(' • '),
                                  });
                                }}
                                title="Delete message"
                                className="p-2 rounded-full border border-rose-200 text-rose-600 hover:bg-rose-50 transition-colors"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Add / Edit Menu / Combo Modal */}
      {isAddMenuOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-sm animate-in fade-in">
          <div className="bg-white rounded-3xl max-w-md w-full max-h-[90dvh] overflow-y-auto p-5 sm:p-6 border border-noir-200 shadow-2xl space-y-4">
            <h3 className="font-bold text-base text-black">
              {editingItemId ? 'Edit Menu Item / Combo' : 'Add Menu Item / Combo'}
            </h3>

            <form onSubmit={handleCreateMenuItem} className="space-y-3">
              {restaurants.length > 1 && !editingItemId && (
                <div>
                  <label className="text-xs font-mono uppercase text-noir-500">Store / Outlet</label>
                  <select
                    value={itemRestaurantId || mainOutlet?.id || ''}
                    onChange={(e) => setItemRestaurantId(e.target.value)}
                    className="w-full mt-1 p-2.5 rounded-xl border border-noir-300 text-xs bg-white"
                  >
                    {restaurants.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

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
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-sm animate-in fade-in">
          <div className="bg-white rounded-3xl max-w-md w-full max-h-[90dvh] overflow-y-auto p-5 sm:p-6 border border-noir-200 shadow-2xl space-y-4">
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
