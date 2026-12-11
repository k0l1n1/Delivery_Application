'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import { FoodItem, CartItemOption } from '@/types/database';
import { formatCurrency } from '@/lib/utils';
import { useCart } from '@/lib/store/cart-store';
import ItemCustomizationModal from '@/components/ui/ItemCustomizationModal';
import { Check } from 'lucide-react';

interface FoodItemCardProps {
  item: FoodItem;
  restaurant: { id: string; name: string; delivery_fee: number };
}

export default function FoodItemCard({ item, restaurant }: FoodItemCardProps) {
  const { addItem, items } = useCart();
  const [modalOpen, setModalOpen] = useState(false);
  const [justAdded, setJustAdded] = useState(false);
  const [qty, setQty] = useState(1);
  const [selectedSize, setSelectedSize] = useState<'Regular' | 'Medium' | 'Large'>('Medium');

  const isSoldOut =
    item.is_available === false ||
    (item.stock_count !== undefined && item.stock_count !== null && item.stock_count <= 0);
  const maxQty =
    item.stock_count !== undefined && item.stock_count !== null ? item.stock_count : 99;

  // Check if item is already in cart
  const inCartCount = items
    .filter((i) => i.food_item_id === item.id)
    .reduce((acc, curr) => acc + curr.quantity, 0);

  const handleAddClick = () => {
    if (isSoldOut) return;
    if (item.customizations && item.customizations.length > 0) {
      setModalOpen(true);
    } else {
      const sizeOption: CartItemOption[] = [
        {
          group_name: 'Size',
          option_id: `size-${selectedSize.toLowerCase()}`,
          option_name: selectedSize,
          price_in_paise: 0,
        },
      ];
      addItem(item, restaurant, sizeOption, qty);
      setQty(1);
      triggerAddedAnimation();
    }
  };

  const triggerAddedAnimation = () => {
    setJustAdded(true);
    setTimeout(() => setJustAdded(false), 1200);
  };

  const handleModalAdd = (customizations: CartItemOption[], quantity: number) => {
    addItem(item, restaurant, customizations, quantity);
    triggerAddedAnimation();
  };

  return (
    <>
      <div className="bg-white dark:bg-noir-900 rounded-2xl border border-noir-200 dark:border-noir-800 p-4 flex flex-col justify-between gap-4 hover:border-black dark:hover:border-noir-500 transition-smooth shadow-subtle dark:shadow-none hover:shadow-premium group">
        <div className="flex gap-4">
          {/* Left Information */}
          <div className="flex-1 flex flex-col justify-between space-y-2">
          <div>
            <div className="flex items-center gap-2 mb-1.5">
              {/* Veg / Non-Veg Indicator */}
              <span
                className={`w-3.5 h-3.5 border ${
                  item.is_veg ? 'border-emerald-500' : 'border-rose-500'
                } flex items-center justify-center p-0.5 rounded-sm`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${item.is_veg ? 'bg-emerald-500' : 'bg-rose-500'}`} />
              </span>

              {item.is_available === false || (item.stock_count !== undefined && item.stock_count !== null && item.stock_count <= 0) ? (
                <span className="text-[10px] font-mono uppercase tracking-wider bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800 px-2 py-0.5 rounded-full font-semibold">
                  Sold Out
                </span>
              ) : item.stock_count !== undefined && item.stock_count !== null ? (
                <span className="text-[10px] font-mono uppercase tracking-wider bg-noir-100 dark:bg-noir-800 text-noir-700 dark:text-noir-300 border border-noir-200 dark:border-noir-700 px-2 py-0.5 rounded-full font-semibold">
                  {item.stock_count} left
                </span>
              ) : null}

              {item.is_popular && item.is_available !== false && (
                <span className="text-[10px] font-mono uppercase tracking-wider bg-black text-white dark:bg-white dark:text-black px-2 py-0.5 rounded-full">
                  Signature
                </span>
              )}
            </div>

            <h4 className="font-bold text-sm text-black dark:text-white group-hover:text-noir-800 dark:group-hover:text-noir-200 transition-colors">
              {item.name}
            </h4>

            <p className="text-xs text-noir-500 dark:text-noir-400 line-clamp-2 mt-1 leading-relaxed">
              {item.description}
            </p>
          </div>

          <div className="flex items-center gap-2 pt-2">
            <span className="font-mono font-bold text-sm text-black dark:text-white">
              {formatCurrency(item.price)}
            </span>
            {item.compare_at_price && (
              <span className="font-mono text-xs text-noir-400 dark:text-noir-500 line-through">
                {formatCurrency(item.compare_at_price)}
              </span>
            )}
          </div>
        </div>

        {/* Right Photo */}
        <div className="relative w-24 h-24 sm:w-28 sm:h-28 rounded-xl overflow-hidden bg-noir-100 dark:bg-noir-800 flex-shrink-0">
          <Image
            src={item.image_url}
            alt={item.name}
            fill
            className={`object-cover transition-smooth ${
              isSoldOut ? 'opacity-50 grayscale' : 'group-hover:scale-105'
            }`}
            sizes="112px"
          />
          {inCartCount > 0 && (
            <span className="absolute top-1.5 right-1.5 bg-black/80 text-white text-[10px] font-mono px-2 py-0.5 rounded-full">
              {inCartCount} in bag
            </span>
          )}
        </div>
        </div>

        {/* Bottom Reference Controls: Size + Stepper + Add To Cart */}
        <div className="pt-2 border-t border-noir-100 dark:border-noir-800 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <label className="text-[11px] font-mono text-noir-500 dark:text-noir-400">Size:</label>
            <select
              value={selectedSize}
              disabled={isSoldOut}
              onChange={(e) => setSelectedSize(e.target.value as 'Regular' | 'Medium' | 'Large')}
              aria-label={`Size for ${item.name}`}
              className="flex-1 max-w-[180px] px-3 py-1.5 rounded-lg border border-noir-300 dark:border-noir-700 bg-transparent text-xs text-black dark:text-white focus:outline-none focus:border-black dark:focus:border-white disabled:opacity-50"
            >
              <option value="Regular" className="bg-white dark:bg-noir-900">Regular</option>
              <option value="Medium" className="bg-white dark:bg-noir-900">Medium</option>
              <option value="Large" className="bg-white dark:bg-noir-900">Large</option>
            </select>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="flex items-center border border-noir-300 dark:border-noir-700 rounded-lg h-9">
              <button
                type="button"
                disabled={isSoldOut || qty <= 1}
                onClick={() => setQty((q) => Math.max(1, q - 1))}
                className="px-2.5 h-full text-xs text-noir-600 dark:text-noir-300 hover:text-black dark:hover:text-white disabled:opacity-40"
              >
                −
              </button>
              <span className="px-2.5 text-xs font-mono font-semibold text-black dark:text-white min-w-[24px] text-center">
                {qty}
              </span>
              <button
                type="button"
                disabled={isSoldOut || qty >= maxQty}
                onClick={() => setQty((q) => Math.min(maxQty, q + 1))}
                className="px-2.5 h-full text-xs text-noir-600 dark:text-noir-300 hover:text-black dark:hover:text-white disabled:opacity-40"
              >
                +
              </button>
            </div>

            <button
              type="button"
              onClick={handleAddClick}
              disabled={isSoldOut}
              className={`flex-1 h-9 px-4 rounded-full text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
                isSoldOut
                  ? 'bg-noir-200 dark:bg-noir-800 text-noir-500 dark:text-noir-400 cursor-not-allowed'
                  : justAdded
                  ? 'bg-emerald-600 text-white'
                  : 'border border-noir-300 dark:border-noir-700 bg-transparent hover:bg-black hover:text-white dark:hover:bg-white dark:hover:text-black text-black dark:text-white'
              }`}
            >
              {isSoldOut ? (
                <span>Sold Out</span>
              ) : justAdded ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>Added</span>
                </>
              ) : (
                <span>Add To Cart</span>
              )}
            </button>
          </div>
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
