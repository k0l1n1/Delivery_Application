import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type { OrderStatus } from "@/types/database";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Format paise into Indian Rupee format (e.g., 25000 -> "₹250")
 */
export function formatCurrency(paise: number): string {
  const rupees = paise / 100;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
    minimumFractionDigits: paise % 100 === 0 ? 0 : 2,
  }).format(rupees);
}

/**
 * Format date string into human friendly format
 */
export function formatDate(dateString: string): string {
  try {
    const date = new Date(dateString);
    return new Intl.DateTimeFormat('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(date);
  } catch {
    return dateString;
  }
}

/**
 * Generate a clean order reference number (e.g., NOIR-8392)
 */
export function couponAvailable(c: import('@/types/database').Coupon) {
  const now = Date.now();
  return c.is_active && (!c.valid_from || Date.parse(c.valid_from) <= now)
    && (!c.valid_until || Date.parse(c.valid_until) > now)
    && (c.usage_limit == null || (c.usage_count ?? 0) < c.usage_limit);
}

/**
 * Detect whether a contact input is an email address or phone number.
 */
export function detectContactType(value: string): 'email' | 'phone' | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (trimmed.includes('@') || /[a-zA-Z]/.test(trimmed)) return 'email';
  if (/^[\d+\s()-]+$/.test(trimmed)) return 'phone';
  return 'email';
}

/**
 * Validate a 10-digit Indian mobile number (also accepts +91 / 91 / leading 0).
 */
export function validatePhoneNumber(value: string):
  | { valid: true; normalized: string }
  | { valid: false; error: string } {
  const trimmed = value.trim();
  if (!trimmed) {
    return { valid: false, error: 'Phone number is required.' };
  }
  if (!/^[\d+\s()-]+$/.test(trimmed)) {
    return { valid: false, error: 'Phone number can only contain digits.' };
  }

  const digits = trimmed.replace(/\D/g, '');
  let national = digits;

  if (digits.length === 12 && digits.startsWith('91')) {
    national = digits.slice(2);
  } else if (digits.length === 11 && digits.startsWith('0')) {
    national = digits.slice(1);
  } else if (digits.length < 10) {
    return { valid: false, error: 'Phone number must be 10 digits.' };
  } else if (digits.length > 10) {
    return { valid: false, error: 'Enter a valid 10-digit mobile number (or +91 format).' };
  }

  if (!/^[6-9]\d{9}$/.test(national)) {
    return { valid: false, error: 'Mobile number must start with 6, 7, 8, or 9.' };
  }

  if (/^(\d)\1{9}$/.test(national)) {
    return { valid: false, error: 'Please enter a valid mobile number.' };
  }

  return { valid: true, normalized: trimmed };
}

/**
 * Validate a contact identifier (email or valid mobile number) and return normalized credentials.
 */
export function validateAuthContact(value: string):
  | { valid: true; type: 'email'; credentials: { email: string } }
  | { valid: true; type: 'phone'; credentials: { phone: string } }
  | { valid: false; error: string } {
  const trimmed = value.trim();
  if (!trimmed) {
    return { valid: false, error: 'Please enter your email address or mobile number.' };
  }

  const type = detectContactType(trimmed);
  if (type === 'phone') {
    const phoneCheck = validatePhoneNumber(trimmed);
    if (!phoneCheck.valid) {
      return { valid: false, error: phoneCheck.error };
    }
    return { valid: true, type: 'phone', credentials: { phone: phoneCheck.normalized } };
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
    return { valid: false, error: 'Please enter a valid email address or mobile number.' };
  }
  return { valid: true, type: 'email', credentials: { email: trimmed } };
}

/**
 * Determine whether an order is a self-pickup from the restaurant rather than campus delivery.
 */
export function isPickupOrder(
  order: { delivery_address?: { id?: string; label?: string; building_name?: string } } | null | undefined
): boolean {
  if (!order?.delivery_address) return false;
  return (
    order.delivery_address.id === 'pickup' ||
    order.delivery_address.label === 'Restaurant Pickup' ||
    order.delivery_address.building_name === 'Pick up from Restaurant'
  );
}

/**
 * Return ordered tracking stages tailored to either campus delivery or restaurant pickup.
 */
export function getOrderStages(
  isPickup: boolean,
  restaurantName?: string
): { key: OrderStatus; label: string; desc: string }[] {
  if (isPickup) {
    const cafeLabel = restaurantName || 'the restaurant';
    return [
      { key: 'placed', label: 'Order Sent to Kitchen', desc: 'Ticket received by kitchen staff' },
      { key: 'confirmed', label: 'Kitchen Confirmed', desc: 'Cooking station preparing ingredients' },
      { key: 'preparing', label: 'Cooking & Thermal Packing', desc: 'Wholesome meal packed fresh' },
      { key: 'ready', label: 'Ready for Counter Pickup', desc: `Packed and waiting at ${cafeLabel} counter` },
      { key: 'delivered', label: 'Picked Up from Restaurant', desc: `Collected from ${cafeLabel} pickup counter` },
    ];
  }

  return [
    { key: 'placed', label: 'Order Sent to Kitchen', desc: 'Ticket received by kitchen staff' },
    { key: 'confirmed', label: 'Kitchen Confirmed', desc: 'Cooking station preparing ingredients' },
    { key: 'preparing', label: 'Cooking & Thermal Packing', desc: 'Wholesome meal packed fresh' },
    { key: 'ready', label: 'Ready for collection', desc: 'Waiting for a courier to collect your order' },
    { key: 'out_for_delivery', label: 'Courier on the Way', desc: 'Approaching your building' },
    { key: 'delivered', label: 'Delivered to Doorstep', desc: 'Handed over at your desk / door' },
  ];
}

/**
 * Update URL query parameters in-place without triggering a navigation reset.
 */
export function updateUrlParams(updates: Record<string, string | null | undefined>) {
  if (typeof window === 'undefined') return;
  const url = new URL(window.location.href);
  for (const [k, v] of Object.entries(updates)) {
    if (v === null || v === undefined || v === '') {
      url.searchParams.delete(k);
    } else {
      url.searchParams.set(k, v);
    }
  }
  const next = url.pathname + url.search + url.hash;
  window.history.replaceState(null, '', next);
}
