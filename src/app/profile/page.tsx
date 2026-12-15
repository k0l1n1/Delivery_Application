'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/store/auth-context';
import { useOrders } from '@/lib/store/order-store';
import { useCart } from '@/lib/store/cart-store';
import { useMenu } from '@/lib/store/menu-store';
import FoodItemCard from '@/components/restaurant/FoodItemCard';
import { formatCurrency, formatDate, isPickupOrder, updateUrlParams } from '@/lib/utils';
import {
  readSessionState,
  usePreserveScroll,
  writeSessionState,
} from '@/lib/hooks/use-preserve-scroll';
import { MOCK_RESTAURANTS } from '@/lib/data/mock-data';
import {
  Building2,
  Package,
  Heart,
  LogOut,
  Plus,
  Trash2,
  ArrowRight,
  RotateCcw,
  Check,
} from 'lucide-react';

export default function ProfilePage() {
  const router = useRouter();
  const { user, isLoading: authLoading, addresses, setSingleAddress, deleteAddress, setDefaultAddress, logout, deleteAccount } = useAuth();
  const { orders } = useOrders();
  const userOrders = user
    ? orders.filter((order) => order.user_id === user.id)
    : [];
  const { addItem, clearCart } = useCart();
  const { siteSettings, restaurants, getDeliveryFeeForLocation } = useMenu();
  const deliveryLocations = siteSettings.deliveryLocations;
  const activeAddresses = addresses.filter((addr) =>
    deliveryLocations.includes(addr.building_name)
  );

  const [activeTab, setActiveTabState] = useState<'orders' | 'addresses' | 'favorites'>('orders');
  const setActiveTab = (tab: 'orders' | 'addresses' | 'favorites') => {
    setActiveTabState(tab);
    updateUrlParams({ tab: tab === 'orders' ? null : tab });
    writeSessionState('millet_profile_state', { activeTab: tab });
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const saved = readSessionState<{ activeTab?: 'orders' | 'addresses' | 'favorites' }>(
      'millet_profile_state',
      {}
    );
    const syncFromUrl = (isInitial = false) => {
      const urlTab = new URLSearchParams(window.location.search).get('tab');
      if (urlTab === 'addresses' || urlTab === 'favorites' || urlTab === 'orders') {
        setActiveTabState(urlTab);
        writeSessionState('millet_profile_state', { activeTab: urlTab });
      } else if (window.location.hash === '#orders') {
        setActiveTabState('orders');
        writeSessionState('millet_profile_state', { activeTab: 'orders' });
      } else if (
        isInitial &&
        (saved.activeTab === 'addresses' || saved.activeTab === 'favorites' || saved.activeTab === 'orders')
      ) {
        setActiveTabState(saved.activeTab);
        updateUrlParams({ tab: saved.activeTab === 'orders' ? null : saved.activeTab });
      }
    };
    syncFromUrl(true);
    const onPop = () => syncFromUrl(false);
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  usePreserveScroll(!authLoading && !!user);
  const [isAddAddressOpen, setIsAddAddressOpen] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);
  const [newBuilding, setNewBuilding] = useState(deliveryLocations[0] || '');
  const [favoriteItemIds, setFavoriteItemIds] = useState<string[]>([]);
  const [avatarFailed, setAvatarFailed] = useState(false);

  useEffect(() => {
    setAvatarFailed(false);
  }, [user?.avatar_url]);

  useEffect(() => {
    if (!user?.id) {
      setFavoriteItemIds([]);
      return;
    }
    const loadFavs = () => {
      try {
        const raw = localStorage.getItem(`millet_favorite_items_${user.id}`);
        setFavoriteItemIds(raw ? (JSON.parse(raw) as string[]) : []);
      } catch {
        setFavoriteItemIds([]);
      }
    };
    loadFavs();
    window.addEventListener('millet-favorites-updated', loadFavs);
    window.addEventListener('storage', loadFavs);
    return () => {
      window.removeEventListener('millet-favorites-updated', loadFavs);
      window.removeEventListener('storage', loadFavs);
    };
  }, [user?.id]);

  const favoriteDishes = (restaurants.length > 0 ? restaurants : MOCK_RESTAURANTS)
    .filter((r) => r.is_active !== false)
    .flatMap((r) =>
      (r.items || [])
        .filter((i) => favoriteItemIds.includes(i.id))
        .map((item) => ({
          item,
          restaurant: { id: r.id, name: r.name, delivery_fee: r.delivery_fee },
        }))
    );

  if (authLoading) {
    return (
      <div className="max-w-xl mx-auto py-24 px-4 text-center">
        <p className="text-xs font-mono text-noir-500 animate-pulse">Loading profile...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="max-w-xl mx-auto py-24 px-4 text-center space-y-4">
        <h2 className="text-xl font-bold">Please sign in to view your profile</h2>
        <Link
          href="/auth/login"
          className="inline-block px-6 py-2.5 rounded-full bg-black text-white text-xs font-semibold"
        >
          Sign In
        </Link>
      </div>
    );
  }

  const handleCreateAddress = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBuilding) return;

    setSingleAddress({
      label: 'Delivery Location',
      building_name: newBuilding,
      block_wing: '',
      room_number: '',
      is_default: false,
    });

    setIsAddAddressOpen(false);
  };

  const handleReorder = (order: (typeof orders)[0]) => {
    clearCart();
    const liveRestaurants = restaurants.length > 0 ? restaurants : MOCK_RESTAURANTS;
    const rest =
      liveRestaurants.find((r) => r.id === order.restaurant_id) || liveRestaurants[0];
    const allLiveItems = liveRestaurants.flatMap((r) => r.items || []);
    order.items.forEach((item) => {
      const foodItem =
        allLiveItems.find(
          (i) => i.id === item.food_item_id || i.name === item.food_name
        ) || {
        id: item.food_item_id,
        restaurant_id: order.restaurant_id,
        name: item.food_name,
        slug: 'item',
        description: '',
        price: item.unit_price,
        image_url: 'https://images.unsplash.com/photo-1546833999-b9f581a1996d?auto=format&fit=crop&w=400&q=80',
        is_veg: true,
        is_available: true,
      };
      addItem(foodItem, { id: rest.id, name: rest.name, delivery_fee: rest.delivery_fee }, item.selected_customizations, item.quantity);
    });
    router.push('/cart');
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10 space-y-6 sm:space-y-8">
      {/* Header Info */}
      <div className="bg-white rounded-3xl border border-noir-200 p-5 sm:p-8 shadow-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-5 sm:gap-6">
        <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
          {user.avatar_url && !avatarFailed ? (
            <img
              src={user.avatar_url}
              alt={user.full_name || 'Profile'}
              referrerPolicy="no-referrer"
              onError={() => setAvatarFailed(true)}
              className="w-12 h-12 sm:w-16 sm:h-16 shrink-0 rounded-full object-cover border-2 border-[#F5C443]"
            />
          ) : (
            <div className="w-12 h-12 sm:w-16 sm:h-16 shrink-0 rounded-full bg-[#F5C443] text-[#1A1714] font-mono text-lg sm:text-xl font-bold flex items-center justify-center">
              {(user.full_name || user.email || 'U').charAt(0).toUpperCase()}
            </div>
          )}
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-extrabold text-black truncate">
                {user.full_name || user.email?.split('@')[0] || 'Customer'}
              </h1>
              <span className="text-[10px] font-mono uppercase bg-noir-100 text-black px-2 py-0.5 rounded-full border border-noir-300">
                {user.roll_number || 'Campus Member'}
              </span>
            </div>
            <p className="text-xs text-noir-500 font-mono break-all sm:break-words">
              {[user.email, user.phone].filter(Boolean).join(' • ')}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto shrink-0">
          <button
            onClick={logout}
            className="flex items-center gap-2 px-4 py-2 rounded-full border border-noir-300 text-xs font-semibold text-noir-700 dark:text-noir-300 hover:bg-noir-100 dark:hover:bg-noir-800 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
          <button
            onClick={() => setShowDeleteConfirm(true)}
            className="flex items-center gap-2 px-4 py-2 rounded-full border border-red-300 dark:border-red-900/60 text-xs font-semibold text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Delete Account</span>
          </button>
        </div>
      </div>

      {/* Delete Account Confirmation Modal */}
      {showDeleteConfirm && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-200">
          <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-6 shadow-2xl space-y-4 animate-in zoom-in-95 duration-200">
            <div className="space-y-1.5">
              <h3 className="text-lg font-bold text-black dark:text-white">
                Delete Account?
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                This will permanently delete your MILLET CAFE account and saved locations from our database. This action cannot be undone.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={isDeletingAccount}
                onClick={() => setShowDeleteConfirm(false)}
                className="px-4 py-2 rounded-full text-xs font-semibold border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeletingAccount}
                onClick={async () => {
                  setIsDeletingAccount(true);
                  await deleteAccount();
                  setIsDeletingAccount(false);
                  setShowDeleteConfirm(false);
                  router.push('/');
                }}
                className="px-4 py-2 rounded-full text-xs font-semibold bg-red-600 text-white hover:bg-red-700 transition-colors disabled:opacity-50"
              >
                {isDeletingAccount ? 'Deleting...' : 'Yes, Delete Account'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-noir-200 pb-3 overflow-x-auto scrollbar-none">
        <button
          onClick={() => setActiveTab('orders')}
          className={`shrink-0 whitespace-nowrap flex items-center gap-2 px-4 py-2.5 sm:py-2 rounded-full text-xs font-semibold transition-colors ${activeTab === 'orders' ? 'bg-[#F5C443] text-[#1A1714]' : 'text-[#5E5850] hover:bg-[#F2EFE7]'
            }`}
        >
          <Package className="w-4 h-4" />
          <span>Order History ({userOrders.length})</span>
        </button>
        <button
          onClick={() => setActiveTab('addresses')}
          className={`shrink-0 whitespace-nowrap flex items-center gap-2 px-4 py-2.5 sm:py-2 rounded-full text-xs font-semibold transition-colors ${activeTab === 'addresses' ? 'bg-[#F5C443] text-[#1A1714]' : 'text-[#5E5850] hover:bg-[#F2EFE7]'
            }`}
        >
          <Building2 className="w-4 h-4" />
          <span>Saved Location ({activeAddresses.length})</span>
        </button>
        <button
          onClick={() => setActiveTab('favorites')}
          className={`shrink-0 whitespace-nowrap flex items-center gap-2 px-4 py-2.5 sm:py-2 rounded-full text-xs font-semibold transition-colors ${activeTab === 'favorites' ? 'bg-[#F5C443] text-[#1A1714]' : 'text-[#5E5850] hover:bg-[#F2EFE7]'
            }`}
        >
          <Heart className="w-4 h-4" />
          <span>Favorite Outlets</span>
        </button>
      </div>

      {/* Content */}
      {activeTab === 'orders' && (
        <div className="space-y-4">
          {userOrders.length > 0 ? (
            userOrders.map((order) => (
              <div
                key={order.id}
                className="bg-white rounded-2xl border border-[#E8E2D5] p-4 sm:p-6 shadow-subtle flex flex-col md:flex-row md:items-center justify-between gap-4 sm:gap-6"
              >
                <div className="flex-1 min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="font-mono font-bold text-sm text-[#1A1714]">
                      #{order.order_number}
                    </span>
                    <span
                      className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full capitalize ${order.status === 'delivered'
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-[#FAF8F3] text-[#1A1714] border border-[#E8E2D5]'
                        }`}
                    >
                      {order.status === 'delivered' && isPickupOrder(order)
                        ? 'Picked Up'
                        : order.status.replace(/_/g, ' ')}
                    </span>
                  </div>

                  <p className="text-sm font-bold text-[#1A1714]">{order.restaurant_name}</p>
                  <p className="text-xs text-[#5E5850]">
                    {isPickupOrder(order) ? (
                      <>
                        Fulfillment: <strong className="text-[#1A1714] font-semibold">Pick up from Restaurant</strong>
                      </>
                    ) : (
                      <>
                        Delivered to:{' '}
                        {order.delivery_address?.room_number ? (
                          <>
                            <strong className="text-[#1A1714] font-semibold">{order.delivery_address.room_number}</strong>,{' '}
                          </>
                        ) : null}
                        <strong className="text-[#1A1714] font-semibold">
                          {order.delivery_address?.building_name || 'Campus'}
                        </strong>
                      </>
                    )}
                  </p>
                  <p className="text-xs sm:text-[13px] text-[#5E5850] leading-relaxed break-words">
                    {(order.items || []).map((i) => `${i.quantity}x ${i.food_name}`).join(', ')}
                  </p>
                  <p className="text-xs text-[#5E5850]">
                    {formatDate(order.created_at)} · Total{' '}
                    <span className="font-mono font-semibold text-[#1A1714]">
                      {formatCurrency(order.total_amount)}
                    </span>
                  </p>
                </div>

                <div className="shrink-0 flex flex-wrap sm:flex-nowrap items-center gap-2.5">
                  <button
                    onClick={() => handleReorder(order)}
                    className="whitespace-nowrap inline-flex items-center justify-center gap-1.5 px-4 py-2.5 sm:py-2 rounded-full border border-[#E8E2D5] bg-white hover:bg-[#FAF8F3] text-xs font-semibold text-[#1A1714] transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reorder</span>
                  </button>
                  <Link
                    href={`/orders/${order.order_number}`}
                    className="whitespace-nowrap inline-flex items-center justify-center gap-1.5 px-4 py-2.5 sm:py-2 rounded-full bg-[#F5C443] text-[#1A1714] hover:bg-[#EAB32E] text-xs font-semibold transition-colors"
                  >
                    <span>Track Order</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            ))
          ) : (
            <div className="py-16 text-center bg-noir-50 rounded-3xl border border-noir-200 space-y-2">
              <p className="font-bold text-black">No past orders found</p>
              <p className="text-xs text-noir-500">Your recent food orders will appear here.</p>
            </div>
          )}
        </div>
      )}

      {activeTab === 'addresses' && (
        <div className="space-y-6">
          <div className="flex justify-between items-center">
            <h3 className="font-bold text-sm text-black">Your Delivery Location</h3>
            <button
              onClick={() => setIsAddAddressOpen(true)}
              className="flex items-center gap-1.5 px-4 py-2 rounded-full bg-black text-white hover:bg-noir-800 text-xs font-semibold transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{activeAddresses.length > 0 ? 'Change Location' : 'Select Location'}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {activeAddresses.map((addr) => (
              <div
                key={addr.id}
                className="bg-white rounded-2xl border border-noir-200 p-5 shadow-subtle space-y-3 flex flex-col justify-between"
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-bold font-mono text-xs uppercase text-black">
                      {addr.building_name}
                    </span>
                    {addr.is_default && (
                      <span className="text-[10px] font-mono uppercase bg-noir-100 text-black px-2 py-0.5 rounded-full border border-noir-300">
                        Primary Location
                      </span>
                    )}
                  </div>
                  {(addr.room_number || addr.block_wing || addr.floor) && (
                    <p className="text-xs text-noir-600 font-mono">
                      {[addr.room_number, addr.block_wing, addr.floor].filter(Boolean).join(' • ')}
                    </p>
                  )}
                  {addr.landmark && <p className="text-xs text-noir-400 italic">Near: {addr.landmark}</p>}
                </div>

                <div className="pt-2 border-t border-noir-100 flex items-center justify-between">
                  {!addr.is_default ? (
                    <button
                      onClick={() => setDefaultAddress(addr.id)}
                      className="text-xs text-noir-600 hover:text-black font-semibold font-mono"
                    >
                      Set as Default
                    </button>
                  ) : (
                    <span className="text-xs text-emerald-600 font-mono flex items-center gap-1">
                      <Check className="w-3 h-3" /> Selected Default
                    </span>
                  )}
                  {addresses.length > 1 && (
                    <button
                      onClick={() => deleteAddress(addr.id)}
                      className="text-noir-400 hover:text-red-600 p-1 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'favorites' && (
        <div className="space-y-6">
          {favoriteDishes.length > 0 && (
            <div className="space-y-3">
              <h3 className="font-bold text-sm text-black">Saved Dishes ({favoriteDishes.length})</h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
                {favoriteDishes.map(({ item, restaurant }) => (
                  <FoodItemCard key={item.id} item={item} restaurant={restaurant} />
                ))}
              </div>
            </div>
          )}

          <div className="space-y-3">
            <h3 className="font-bold text-sm text-black">Active Outlets</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {(restaurants.length > 0 ? restaurants : MOCK_RESTAURANTS)
                .filter((r) => r.is_active !== false)
                .map((r) => (
                  <div
                    key={r.id}
                    className="bg-white rounded-2xl border border-noir-200 p-4 flex gap-4 items-center shadow-subtle"
                  >
                    <div className="w-20 h-20 rounded-xl overflow-hidden relative flex-shrink-0">
                      <img src={r.cover_image} alt={r.name} className="w-full h-full object-cover" />
                    </div>
                    <div className="flex-1 space-y-1">
                      <h4 className="font-bold text-sm">{r.name}</h4>
                      <p className="text-xs text-noir-500">{r.cuisines.join(' • ')}</p>
                      <p className="text-xs font-mono font-bold">{r.rating}★ ({r.rating_count} reviews)</p>
                    </div>
                    <Link
                      href={`/restaurants/${r.slug}`}
                      className="px-3 py-1.5 rounded-full bg-black text-white text-xs font-semibold"
                    >
                      Order
                    </Link>
                  </div>
                ))}
            </div>
          </div>
        </div>
      )}

      {/* Add Delivery Location Modal */}
      {isAddAddressOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 border border-noir-200 shadow-2xl space-y-4">
            <h3 className="font-bold text-base text-black">Select Delivery Location</h3>
            <form onSubmit={handleCreateAddress} className="space-y-4">
              <div>
                <label className="text-xs font-mono uppercase text-noir-500">Delivery Location</label>
                <select
                  value={newBuilding}
                  onChange={(e) => setNewBuilding(e.target.value)}
                  className="w-full mt-1 p-3 rounded-xl border border-noir-300 text-xs bg-white"
                >
                  {deliveryLocations.map((b) => {
                    const defaultFee = restaurants[0]?.delivery_fee ?? 0;
                    const fee = getDeliveryFeeForLocation(b, defaultFee);
                    return (
                      <option key={b} value={b}>
                        {b} — {fee === 0 ? 'Free Delivery' : `₹${Math.round(fee / 100)}`}
                      </option>
                    );
                  })}
                </select>
                <p className="text-[11px] text-noir-500 font-mono mt-2">
                  Delivery is only available to these designated campus locations.
                </p>
              </div>
              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsAddAddressOpen(false)}
                  className="flex-1 py-2.5 rounded-full border border-noir-300 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-full bg-black text-white text-xs font-semibold hover:bg-noir-800"
                >
                  Save Location
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
