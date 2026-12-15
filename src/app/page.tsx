'use client';

import React, { useState, useMemo, useEffect } from 'react';
import { MOCK_CATEGORIES } from '@/lib/data/mock-data';
import { useMenu } from '@/lib/store/menu-store';
import { updateUrlParams } from '@/lib/utils';
import {
  readSessionState,
  usePreserveScroll,
  writeSessionState,
} from '@/lib/hooks/use-preserve-scroll';
import FoodItemCard from '@/components/restaurant/FoodItemCard';
import {
  Search,
  X,
} from 'lucide-react';

export default function HomePage() {
  const { restaurants, coupons, siteSettings } = useMenu();
  const [searchQuery, setSearchQueryState] = useState('');
  const [selectedCategory, setSelectedCategoryState] = useState<string>('all');
  const [homeStateReady, setHomeStateReady] = useState(false);

  const setSearchQuery = (val: string) => {
    setSearchQueryState(val);
    writeSessionState('millet_home_state', {
      selectedCategory,
      searchQuery: val,
    });
  };

  const setSelectedCategory = (cat: string) => {
    setSelectedCategoryState(cat);
    updateUrlParams({ category: cat === 'all' ? null : cat, q: null });
    writeSessionState('millet_home_state', {
      selectedCategory: cat,
      searchQuery,
    });
  };

  useEffect(() => {
    const validCats = ['combo', 'non-veg', 'veg', 'drinks', 'snacks', 'all'];
    const saved = readSessionState<{ selectedCategory?: string; searchQuery?: string }>(
      'millet_home_state',
      {}
    );

    const handleUrlState = (isInitial = false) => {
      if (typeof window !== 'undefined') {
        const params = new URLSearchParams(window.location.search);
        const cat = params.get('category');
        if (cat && validCats.includes(cat)) {
          setSelectedCategoryState(cat);
        } else if (isInitial && saved.selectedCategory && validCats.includes(saved.selectedCategory)) {
          setSelectedCategoryState(saved.selectedCategory);
          updateUrlParams({
            category: saved.selectedCategory === 'all' ? null : saved.selectedCategory,
          });
        } else {
          setSelectedCategoryState('all');
        }
        const q = params.get('q');
        if (q) {
          setSearchQueryState(q);
        } else if (isInitial && saved.searchQuery) {
          setSearchQueryState(saved.searchQuery);
        }
      }
    };

    handleUrlState(true);
    setHomeStateReady(true);
    const onPop = () => handleUrlState(false);
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  usePreserveScroll(homeStateReady);

  // Flatten all campus food items from active outlets
  const allFoodItems = useMemo(() => {
    return restaurants
      .filter((r) => r.is_active !== false)
      .flatMap((r) =>
        (r.items || []).map((item) => ({
          item,
          restaurant: { id: r.id, name: r.name, delivery_fee: r.delivery_fee },
        }))
      );
  }, [restaurants]);

  // Filter food items
  const filteredItems = useMemo(() => {
    return allFoodItems.filter(({ item }) => {
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchName = item.name.toLowerCase().includes(q);
        const matchDesc = item.description.toLowerCase().includes(q);
        const matchCat = item.category_name?.toLowerCase().includes(q);
        if (!matchName && !matchDesc && !matchCat) return false;
      }

      if (selectedCategory === 'all') return true;

      if (selectedCategory === 'combo') {
        return (
          item.category_name?.toLowerCase() === 'combo' ||
          item.slug.includes('combo') ||
          item.name.toLowerCase().includes('combo')
        );
      }

      if (selectedCategory === 'non-veg') {
        return !item.is_veg || item.category_name?.toLowerCase() === 'non veg';
      }

      if (selectedCategory === 'veg') {
        return item.is_veg || item.category_name?.toLowerCase() === 'veg';
      }

      if (selectedCategory === 'drinks') {
        return (
          item.category_name?.toLowerCase() === 'drinks' ||
          item.slug.includes('brew') ||
          item.slug.includes('juice') ||
          item.slug.includes('detox') ||
          item.slug.includes('coffee') ||
          item.slug.includes('tea') ||
          item.slug.includes('buttermilk') ||
          item.slug.includes('chaas') ||
          item.name.toLowerCase().includes('brew') ||
          item.name.toLowerCase().includes('juice') ||
          item.name.toLowerCase().includes('tea') ||
          item.name.toLowerCase().includes('coffee')
        );
      }

      if (selectedCategory === 'snacks') {
        return (
          item.category_name?.toLowerCase() === 'snacks' ||
          item.slug.includes('wrap') ||
          item.slug.includes('roll') ||
          item.slug.includes('burger') ||
          item.slug.includes('brownie') ||
          item.slug.includes('snack') ||
          item.slug.includes('tikka') ||
          item.name.toLowerCase().includes('wrap') ||
          item.name.toLowerCase().includes('roll') ||
          item.name.toLowerCase().includes('burger') ||
          item.name.toLowerCase().includes('brownie') ||
          item.name.toLowerCase().includes('snack')
        );
      }

      return true;
    });
  }, [allFoodItems, searchQuery, selectedCategory]);

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-5 sm:py-8 space-y-5 sm:space-y-8">
      {/* Top Warm Header & Search Bar */}
      <div className="bg-[#F2EFE7] border border-[#E8E2D5] rounded-2xl sm:rounded-3xl p-4 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-3xl font-extrabold tracking-tight text-[#1A1714]">
            {siteSettings.menuTitle}
          </h1>
          <p className="text-xs sm:text-sm text-[#5E5850] mt-0.5">
            Fresh millet bowls, wraps &amp; drinks delivered on campus
          </p>
        </div>

        {/* Search Bar */}
        <div className="relative group flex items-center bg-white rounded-full border border-[#E8E2D5] p-1.5 shadow-subtle focus-within:border-[#F5C443] transition-all w-full sm:max-w-md">
          <Search className="ml-2.5 sm:ml-3 w-4 h-4 text-noir-500 flex-shrink-0" />
          <input
            type="search"
            aria-label="Search bowls, wraps, drinks"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search bowls, wraps, drinks..."
            className="flex-1 min-w-0 px-2.5 sm:px-3 py-1.5 bg-transparent focus:outline-none text-sm text-[#1A1714] placeholder:text-noir-400"
          />
          {searchQuery && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => setSearchQuery('')}
              className="mr-1 text-noir-500 hover:text-black p-1.5 rounded-full hover:bg-noir-100 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          )}
          <span className="px-3.5 sm:px-4 py-1.5 rounded-full bg-[#F5C443] text-[#1A1714] text-xs font-semibold select-none shrink-0">
            Search
          </span>
        </div>
      </div>

      {/* Running Offer / Notification Banner */}
      {(() => {
        const activeCouponTexts = coupons
          .filter((c) => c.is_active)
          .map(
            (c) =>
              `Use code ${c.code} for ${c.discount_type === 'percentage'
                ? `${c.discount_value}% OFF`
                : `₹${Math.round(c.discount_value / 100)} OFF`
              }${c.min_order_amount > 0 ? ` on orders above ₹${Math.round(c.min_order_amount / 100)}` : ''}`
          );
        const customAnnouncements =
          Array.isArray(siteSettings.announcementMessages) && siteSettings.announcementMessages.length > 0
            ? siteSettings.announcementMessages.filter((m) => m.trim())
            : siteSettings.announcementText?.trim()
              ? [siteSettings.announcementText.trim()]
              : [];
        const tickerItems = [...customAnnouncements, ...activeCouponTexts];
        if (tickerItems.length === 0) return null;
        const tickerLine = tickerItems.join('   •   ');

        return (
          <div
            role="region"
            aria-label="Offers and updates"
            className="bg-white border border-[#E8E2D5] rounded-full px-2.5 sm:px-3 py-2 flex items-center gap-2.5 sm:gap-3 shadow-2xs overflow-hidden"
          >
            <span className="shrink-0 px-2.5 sm:px-3 py-1 rounded-full bg-[#F5C443] text-[#1A1714] text-[10px] font-mono font-bold uppercase tracking-wider">
              Offers
            </span>
            <div className="flex-1 overflow-hidden relative">
              <div className="animate-marquee text-xs font-medium text-[#1A1714] whitespace-nowrap">
                <span className="pr-12">{tickerLine}</span>
                <span className="pr-12" aria-hidden="true">{tickerLine}</span>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Food Categories Strip */}
      <div className="border-b border-[#E8E2D5] dark:border-noir-800/80 pb-3 transition-colors">
        <div className="flex items-center gap-2 overflow-x-auto scrollbar-none py-1">
          <button
            onClick={() => setSelectedCategory('all')}
            className={`px-4 py-2 rounded-full text-xs font-semibold whitespace-nowrap transition-all ${selectedCategory === 'all'
              ? 'bg-[#F5C443] text-[#1A1714] shadow-xs'
              : 'bg-white dark:bg-[#121212] text-[#6B655D] dark:text-noir-300 hover:text-[#1A1714] dark:hover:text-white border border-[#E8E2D5] dark:border-noir-800 hover:border-[#D5CCB8] dark:hover:border-noir-700'
              }`}
          >
            All
          </button>
          {MOCK_CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              onClick={() => setSelectedCategory(cat.slug)}
              className={`px-4 py-2 rounded-full text-xs font-semibold whitespace-nowrap transition-all ${selectedCategory === cat.slug
                ? 'bg-[#F5C443] text-[#1A1714] shadow-xs'
                : 'bg-white dark:bg-[#121212] text-[#6B655D] dark:text-noir-300 hover:text-[#1A1714] dark:hover:text-white border border-[#E8E2D5] dark:border-noir-800 hover:border-[#D5CCB8] dark:hover:border-noir-700'
                }`}
            >
              {cat.name}
            </button>
          ))}
        </div>
      </div>

      {/* Main Food Items Grid */}
      <div className="space-y-4">
        <div className="flex items-center justify-between text-xs font-mono text-noir-500 dark:text-noir-400">
          <span>
            <strong className="text-black dark:text-white font-semibold">{filteredItems.length}</strong> Dishes Available for Delivery
          </span>
          {selectedCategory !== 'all' && (
            <button
              onClick={() => setSelectedCategory('all')}
              className="text-noir-500 hover:text-black dark:text-noir-400 dark:hover:text-white transition-colors"
            >
              Clear filter ×
            </button>
          )}
        </div>

        {filteredItems.length > 0 ? (
          <div className="grid grid-cols-1 min-[370px]:grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
            {filteredItems.map(({ item, restaurant }) => (
              <FoodItemCard key={item.id} item={item} restaurant={restaurant} />
            ))}
          </div>
        ) : (
          <div className="py-20 text-center bg-noir-50 dark:bg-noir-900 rounded-3xl border border-noir-200 dark:border-noir-800 space-y-3">
            <p className="font-bold text-black dark:text-white">No food items found matching your filter.</p>
            <button
              onClick={() => {
                setSearchQuery('');
                setSelectedCategory('all');
              }}
              className="px-5 py-2 rounded-full bg-black text-white dark:bg-white dark:text-black text-xs font-semibold"
            >
              Reset Filters
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
