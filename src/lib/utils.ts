import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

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
    maximumFractionDigits: 0,
    minimumFractionDigits: 0,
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
export function generateOrderNumber(): string {
  const randomPart = Math.floor(1000 + Math.random() * 9000);
  return `MC-${randomPart}`;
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
 * Validate a contact identifier (email or 10+ digit phone) and return normalized credentials.
 */
export function validateAuthContact(value: string):
  | { valid: true; type: 'email'; credentials: { email: string } }
  | { valid: true; type: 'phone'; credentials: { phone: string } }
  | { valid: false; error: string } {
  const trimmed = value.trim();
  if (!trimmed) {
    return { valid: false, error: 'Please enter your email address or phone number.' };
  }

  const type = detectContactType(trimmed);
  if (type === 'phone') {
    const digitsOnly = trimmed.replace(/\D/g, '');
    if (digitsOnly.length < 10) {
      return { valid: false, error: 'Please enter a valid 10-digit phone number.' };
    }
    return { valid: true, type: 'phone', credentials: { phone: trimmed } };
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
    return { valid: false, error: 'Please enter a valid email address or phone number.' };
  }
  return { valid: true, type: 'email', credentials: { email: trimmed } };
}
