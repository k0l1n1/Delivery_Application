'use client';

import React, { useState, useMemo, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { MOCK_CATEGORIES } from '@/lib/data/mock-data';
import { useMenu } from '@/lib/store/menu-store';
import RestaurantCard from '@/components/restaurant/RestaurantCard';
import { Search, SlidersHorizontal, ArrowUpDown, X } from 'lucide-react';

function RestaurantListingContent() {
  const searchParams = useSearchParams();
  const { restaurants } = useMenu();
  const initialCategory = searchParams.get('category') || 'all';

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>(initialCategory);
  const [selectedPrice, setSelectedPrice] = useState<string>('all');
  const [selectedRating, setSelectedRating] = useState<number>(0);
  const [maxDeliveryTime, setMaxDeliveryTime] = useState<number>(60);
  const [sortBy, setSortBy] = useState<'popularity' | 'rating' | 'delivery_time'>('popularity');
  const [isFilterOpen, setIsFilterOpen] = useState(false);

  const filteredRestaurants = useMemo(() => {
    return restaurants.filter((r) => {
      if (r.is_active === false) return false;
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const matchesName = r.name.toLowerCase().includes(query);
        const matchesCuisine = r.cuisines.some((c) => c.toLowerCase().includes(query));
        const matchesItem = r.items?.some((i) => i.name.toLowerCase().includes(query));
        if (!matchesName && !matchesCuisine && !matchesItem) return false;
      }

      if (selectedCategory !== 'all') {
        const catObj = MOCK_CATEGORIES.find((c) => c.slug === selectedCategory);
        const catName = catObj?.name.toLowerCase() || selectedCategory.toLowerCase();
        const matchesCuisine = r.cuisines.some((c) => c.toLowerCase().includes(catName));
        const matchesItemCat = r.items?.some(
          (i) => i.category_name?.toLowerCase().includes(catName)
        );
        if (!matchesCuisine && !matchesItemCat) return false;
      }

      if (selectedPrice !== 'all' && r.price_range !== selectedPrice) {
        return false;
      }

      if (selectedRating > 0 && r.rating < selectedRating) {
        return false;
      }

      if (r.delivery_time_max > maxDeliveryTime) {
        return false;
      }

      return true;
    }).sort((a, b) => {
      if (sortBy === 'rating') return b.rating - a.rating;
      if (sortBy === 'delivery_time') return a.delivery_time_min - b.delivery_time_min;
      return b.rating_count - a.rating_count;
    });
  }, [restaurants, searchQuery, selectedCategory, selectedPrice, selectedRating, maxDeliveryTime, sortBy]);

  const resetFilters = () => {
    setSearchQuery('');
    setSelectedCategory('all');
    setSelectedPrice('all');
    setSelectedRating(0);
    setMaxDeliveryTime(60);
    setSortBy('popularity');
  };

  const hasActiveFilters =
    selectedCategory !== 'all' ||
    selectedPrice !== 'all' ||
    selectedRating > 0 ||
    maxDeliveryTime < 60 ||
    searchQuery.trim() !== '';

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      {/* Title & Search Bar */}
      <div className="bg-[#F2EFE7] border border-[#E8E2D5] rounded-3xl p-6 space-y-4">
        <div>
          <span className="text-xs font-mono uppercase tracking-widest text-[#6B655D]">Millet Cafe Outlets</span>
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#1A1714] mt-1">
            Kitchens & Outlets
          </h1>
          <p className="text-xs sm:text-sm text-[#6B655D] max-w-xl mt-1">
            Order organic grain bowls, warm wraps, and cold-pressed drinks delivered straight to your building.
          </p>
        </div>

        {/* Search & Sort Controls */}
        <div className="flex flex-col sm:flex-row gap-3 pt-2">
          <div className="relative flex-1 flex items-center bg-white rounded-full border border-[#E8E2D5] p-1 shadow-subtle focus-within:border-[#F5C443]">
            <Search className="ml-3 w-4 h-4 text-noir-400 flex-shrink-0" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search dishes, bowls, wraps, coffee, juices..."
              className="flex-1 px-3 py-2 bg-transparent focus:outline-none text-sm text-[#1A1714] placeholder:text-noir-400"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="mr-2 text-noir-400 hover:text-black"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <div className="relative flex items-center">
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as any)}
                aria-label="Sort canteens by"
                className="appearance-none bg-white border border-noir-300 rounded-full pl-4 pr-10 py-3 text-xs font-semibold text-black focus:outline-none focus:border-black cursor-pointer shadow-subtle"
              >
                <option value="popularity">Most Ordered</option>
                <option value="rating">Highest Rated</option>
                <option value="delivery_time">Fastest Delivery</option>
              </select>
              <ArrowUpDown className="absolute right-3.5 w-3.5 h-3.5 text-noir-500 pointer-events-none" />
            </div>

            <button
              onClick={() => setIsFilterOpen(!isFilterOpen)}
              className={`flex items-center gap-2 px-4 py-3 rounded-full border text-xs font-semibold transition-colors shadow-subtle ${
                isFilterOpen || hasActiveFilters
                  ? 'border-black bg-black text-white'
                  : 'border-noir-300 bg-white text-black hover:bg-noir-50'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Filters</span>
              {hasActiveFilters && <span className="w-2 h-2 rounded-full bg-white" />}
            </button>
          </div>
        </div>

        {/* Expandable Filter Panel */}
        {isFilterOpen && (
          <div className="p-4 rounded-2xl border border-noir-200 bg-noir-50 flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-2 text-xs">
              <span className="font-mono uppercase text-noir-500">Min Rating:</span>
              {[0, 4, 4.5].map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setSelectedRating(r)}
                  className={`px-3 py-1 rounded-full font-mono text-xs ${
                    selectedRating === r ? 'bg-black text-white' : 'bg-white border border-noir-200 text-noir-700'
                  }`}
                >
                  {r === 0 ? 'Any' : `${r}+ ★`}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2 text-xs">
              <span className="font-mono uppercase text-noir-500">Price:</span>
              {['all', '₹', '₹₹', '₹₹₹'].map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setSelectedPrice(p)}
                  className={`px-3 py-1 rounded-full font-mono text-xs ${
                    selectedPrice === p ? 'bg-black text-white' : 'bg-white border border-noir-200 text-noir-700'
                  }`}
                >
                  {p === 'all' ? 'All' : p}
                </button>
              ))}
            </div>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="ml-auto text-xs font-mono text-red-600 hover:underline"
              >
                Reset All
              </button>
            )}
          </div>
        )}
      </div>

      {/* Category Pills Strip */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none">
        <button
          onClick={() => setSelectedCategory('all')}
          className={`px-4 py-2 rounded-full text-xs font-semibold whitespace-nowrap transition-colors ${
            selectedCategory === 'all'
              ? 'bg-[#F5C443] text-[#1A1714]'
              : 'bg-white border border-[#E8E2D5] text-[#6B655D] hover:bg-[#F2EFE7]'
          }`}
        >
          All
        </button>
        {MOCK_CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            onClick={() => setSelectedCategory(cat.slug)}
            className={`px-4 py-2 rounded-full text-xs font-semibold whitespace-nowrap transition-colors ${
              selectedCategory === cat.slug
                ? 'bg-[#F5C443] text-[#1A1714]'
                : 'bg-white border border-[#E8E2D5] text-[#6B655D] hover:bg-[#F2EFE7]'
            }`}
          >
            {cat.name}
          </button>
        ))}
      </div>

      {/* Results Header */}
      <div className="flex items-center justify-between text-xs font-mono text-noir-500 border-b border-noir-100 pb-3">
        <span>{filteredRestaurants.length} Campus Food Point(s) delivering on campus</span>
        {hasActiveFilters && <span>Filtered Results</span>}
      </div>

      {/* Grid */}
      {filteredRestaurants.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {filteredRestaurants.map((restaurant) => (
            <RestaurantCard key={restaurant.id} restaurant={restaurant} />
          ))}
        </div>
      ) : (
        <div className="text-center py-20 space-y-4 bg-noir-50 rounded-3xl border border-noir-200 p-8">
          <p className="text-lg font-bold text-black">No campus canteens match your query.</p>
          <button
            onClick={resetFilters}
            className="px-6 py-2.5 rounded-full bg-black text-white text-xs font-semibold hover:bg-noir-800 transition-colors"
          >
            Clear Filters
          </button>
        </div>
      )}
    </div>
  );
}

export default function RestaurantListingPage() {
  return (
    <Suspense fallback={<div className="p-12 text-center font-mono text-sm">Loading campus kitchens...</div>}>
      <RestaurantListingContent />
    </Suspense>
  );
}
