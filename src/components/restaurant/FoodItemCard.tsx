

'use client';

import React, { useState, useEffect } from 'react';
import Image from 'next/image';
import { FoodItem, CartItemOption } from '@/types/database';
import { formatCurrency } from '@/lib/utils';
import { useCart } from '@/lib/store/cart-store';
import { useAuth } from '@/lib/store/auth-context';
import ItemCustomizationModal from '@/components/ui/ItemCustomizationModal';
import { Plus, Check, Star, Clock, Heart } from 'lucide-react';

interface FoodItemCardProps {
  item: FoodItem;
  restaurant: { id: string; name: string; delivery_fee: number };
}

export default function FoodItemCard({
  item,
  restaurant,
}: FoodItemCardProps & { isPaused?: boolean }) {
  const { addItem, items } = useCart();
  const { user } = useAuth();
  const [modalOpen, setModalOpen] = useState(false);
  const [justAdded, setJustAdded] = useState(false);
  const [liked, setLiked] = useState(false);
  const favKey = `millet_favorite_items_${user?.id || 'guest'}`;

  useEffect(() => {
    try {
      const raw = localStorage.getItem(favKey);
      if (raw) {
        const ids = JSON.parse(raw) as string[];
        setLiked(Array.isArray(ids) && ids.includes(item.id));
      } else {
        setLiked(false);
      }
    } catch {
      setLiked(false);
    }
  }, [favKey, item.id]);

  const toggleLiked = () => {
    setLiked((prev) => {
      const next = !prev;
      try {
        const raw = localStorage.getItem(favKey);
        const current = raw ? (JSON.parse(raw) as string[]) : [];
        const updated = next
          ? Array.from(new Set([...current, item.id]))
          : current.filter((id) => id !== item.id);
        localStorage.setItem(favKey, JSON.stringify(updated));
        window.dispatchEvent(new Event('millet-favorites-updated'));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const isSoldOut =
    item.is_available === false ||
    (item.stock_count !== undefined && item.stock_count !== null && item.stock_count <= 0);

  // Check if item is already in cart
  const inCartCount = items
    .filter((i) => i.food_item_id === item.id)
    .reduce((acc, curr) => acc + curr.quantity, 0);

  const atMaxStock =
    item.stock_count !== undefined &&
    item.stock_count !== null &&
    inCartCount >= item.stock_count;

  const triggerAddedAnimation = () => {
    setJustAdded(true);
    setTimeout(() => setJustAdded(false), 1100);
  };

  const handleAddClick = () => {
    if (isSoldOut || atMaxStock) return;
    if (item.customizations && item.customizations.length > 0) {
      setModalOpen(true);
    } else {
      addItem(item, restaurant, [], 1);
      triggerAddedAnimation();
    }
  };

  const handleModalAdd = (customizations: CartItemOption[], quantity: number) => {
    addItem(item, restaurant, customizations, quantity);
    triggerAddedAnimation();
  };

  const prepMins = item.preparation_time_minutes || 15;

  return (
    <>
      <div className="bg-white dark:bg-[#121215] rounded-2xl border border-noir-200/80 dark:border-noir-800 p-2.5 sm:p-3 flex flex-col justify-between gap-2.5 hover:border-black dark:hover:border-noir-600 transition-all shadow-subtle dark:shadow-none hover:shadow-premium group">
        {/* Top Media & Badges */}
        <div className="relative w-full h-32 sm:h-36 rounded-xl overflow-hidden bg-noir-100 dark:bg-noir-900">
          <Image
            src={item.image_url}
            alt={item.name}
            fill
            className={`object-cover transition-transform duration-300 ${isSoldOut ? 'opacity-45 grayscale' : 'group-hover:scale-105'
              }`}
            sizes="(max-width: 768px) 100vw, 33vw"
          />

          {/* Top-Left Status Badge (Sold Out / Stock Left / Signature) */}
          <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
            {isSoldOut ? (
              <span className="px-2.5 py-1 rounded-full text-[10px] font-mono uppercase font-bold tracking-wider bg-rose-600 text-white shadow-sm">
                Sold Out
              </span>
            ) : item.stock_count !== undefined && item.stock_count !== null ? (
              <span className="px-2.5 py-1 rounded-full text-[10px] font-mono uppercase font-bold tracking-wider bg-[#F5C443] text-black shadow-sm">
                {item.stock_count} Left
              </span>
            ) : item.is_popular ? (
              <span className="px-2.5 py-1 rounded-full text-[10px] font-mono uppercase font-bold tracking-wider bg-[#F5C443] text-black shadow-sm">
                Signature
              </span>
            ) : null}
          </div>

          {/* Top-Right Favorite Heart */}
          <button
            type="button"
            onClick={toggleLiked}
            aria-label={liked ? 'Remove from favorites' : 'Save to favorites'}
            className="absolute top-2 right-2 w-9 h-9 rounded-full bg-white/95 dark:bg-black/65 backdrop-blur-sm flex items-center justify-center shadow-sm hover:scale-105 transition-transform"
          >
            <Heart
              className={`w-4 h-4 transition-colors ${liked
                ? 'fill-[#F5C443] text-[#F5C443]'
                : 'text-noir-600 dark:text-noir-300'
                }`}
            />
          </button>

          {/* In Bag Pill */}
          {inCartCount > 0 && !isSoldOut && (
            <span className="absolute bottom-2.5 right-2.5 px-2.5 py-0.5 rounded-full bg-black/85 text-white text-[10px] font-mono font-semibold">
              {inCartCount} in bag
            </span>
          )}
        </div>

        {/* Middle Info */}
        <div className="space-y-1 px-0.5">
          <div className="flex items-start justify-between gap-1.5">
            <h4 className="font-bold text-[13px] sm:text-sm text-black dark:text-white leading-snug line-clamp-2 min-h-[2.25rem] sm:min-h-0">
              {item.name}
            </h4>
            <span
              title={item.is_veg ? 'Veg' : 'Non-Veg'}
              className={`w-3.5 h-3.5 mt-0.5 shrink-0 border ${item.is_veg ? 'border-emerald-600' : 'border-rose-600'
                } flex items-center justify-center p-0.5 rounded-sm`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${item.is_veg ? 'bg-emerald-600' : 'bg-rose-600'
                  }`}
              />
            </span>
          </div>

          <p className="text-xs sm:text-[11px] text-noir-600 dark:text-noir-400 line-clamp-2 leading-relaxed min-h-[2.25rem] sm:min-h-[1.9rem]">
            {item.description}
          </p>

          {/* Rating & Prep Time */}
          <div className="flex items-center gap-3 pt-0.5 text-[11px] text-noir-600 dark:text-noir-400">
            <span className="inline-flex items-center gap-1 font-semibold text-black dark:text-white">
              <Star className="w-3 h-3 fill-[#F5C443] text-[#F5C443]" />
              <span>4.8</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <Clock className="w-3 h-3 text-noir-400" />
              <span>{prepMins}-{prepMins + 5} min</span>
            </span>
          </div>
        </div>

        {/* Bottom Price & Circular Add Button */}
        <div className="flex items-center justify-between pt-0.5 px-0.5">
          <div className="flex items-baseline gap-1.5">
            <span className="font-mono font-extrabold text-sm sm:text-base text-black dark:text-white">
              {formatCurrency(item.price)}
            </span>
            {item.compare_at_price && item.compare_at_price > item.price && (
              <span className="font-mono text-[11px] text-noir-400 dark:text-noir-500 line-through">
                {formatCurrency(item.compare_at_price)}
              </span>
            )}
          </div>

          {isSoldOut ? (
            <span className="px-2.5 py-1 rounded-full bg-noir-200 dark:bg-noir-800 text-noir-500 dark:text-noir-400 text-[10px] font-semibold cursor-not-allowed">
              Sold Out
            </span>
          ) : (
            <button
              type="button"
              onClick={handleAddClick}
              disabled={atMaxStock}
              title={atMaxStock ? 'Max available stock in bag' : `Add ${item.name} to cart`}
              aria-label={`Add ${item.name} to cart`}
              className={`w-9 h-9 rounded-full flex items-center justify-center shadow-sm transition-all ${atMaxStock
                ? 'bg-noir-200 text-noir-400 cursor-not-allowed'
                : justAdded
                  ? 'bg-emerald-600 text-white scale-105'
                  : 'bg-[#F5C443] hover:bg-[#eab32e] text-[#1A1714] hover:scale-105 active:scale-95'
                }`}
            >
              {justAdded ? (
                <Check className="w-3.5 h-3.5 stroke-[2.5]" />
              ) : (
                <Plus className="w-4 h-4 stroke-[2.25]" />
              )}
            </button>
          )}
        </div>
      </div>

      <ItemCustomizationModal
        item={item}
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        onAddToCart={handleModalAdd}
      />
    </>
  );
}
