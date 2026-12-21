import type { CurrencyCode } from '../types/models';
import { AFRICAN_MARKETS } from './plans';

const CURRENCY_META: Record<CurrencyCode, { symbol: string; locale: string }> = {
  NGN: { symbol: '₦', locale: 'en-NG' },
  GHS: { symbol: 'GH₵', locale: 'en-GH' },
  KES: { symbol: 'KSh', locale: 'en-KE' },
  UGX: { symbol: 'USh', locale: 'en-UG' },
  ZAR: { symbol: 'R', locale: 'en-ZA' },
};

export function formatMoney(amount: number, currency: CurrencyCode = 'NGN'): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const meta = CURRENCY_META[currency] || CURRENCY_META.NGN;
  const formatted = new Intl.NumberFormat(meta.locale, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(safe);
  return `${meta.symbol}${formatted}`;
}

export function formatDate(isoOrDate?: string): string {
  if (!isoOrDate) return '—';
  const d = new Date(isoOrDate);
  if (Number.isNaN(d.getTime())) return isoOrDate;
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(d);
}

export function formatShortDate(isoOrDate?: string): string {
  if (!isoOrDate) return '—';
  const d = new Date(isoOrDate);
  if (Number.isNaN(d.getTime())) return isoOrDate;
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
  }).format(d);
}

export function makeSlug(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60) || 'service-business';
}

export function normalizePhoneForWhatsApp(phone: string, countryCode: string = 'NG'): string {
  const digits = phone.replace(/[^\d]/g, '');
  if (!digits) return '';
  const market = AFRICAN_MARKETS.find((m) => m.country === countryCode) || AFRICAN_MARKETS[0];
  const dialDigits = market.dialCode.replace(/\D/g, '');
  if (digits.startsWith(dialDigits)) return digits;
  if (digits.startsWith('0')) return `${dialDigits}${digits.slice(1)}`;
  return digits.length <= 10 ? `${dialDigits}${digits}` : digits;
}

export function buildWhatsAppUrl(phone: string, message: string, countryCode: string = 'NG'): string {
  const normalized = normalizePhoneForWhatsApp(phone, countryCode);
  const text = encodeURIComponent(message);
  return normalized ? `https://wa.me/${normalized}?text=${text}` : `https://wa.me/?text=${text}`;
}

export function buildEmailUrl(email: string, subject: string, body: string): string {
  return `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function makeDocNumber(prefix: 'QT' | 'INV' | 'RCT', seq: number): string {
  const year = new Date().getFullYear();
  return `${prefix}-${year}-${String(seq).padStart(4, '0')}`;
}

export function sanitizeCsvCell(val: string | number | undefined): string {
  const str = String(val ?? '');
  const escaped = str.replace(/"/g, '""');
  return `"${escaped}"`;
}

export async function compressImageFile(file: File, maxWidth = 640, quality = 0.72): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image format.'));
      img.onload = () => {
        const scale = Math.min(1, maxWidth / Math.max(img.width, 1));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return reject(new Error('Canvas unavailable.'));
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function isValidSafeUrl(url?: string): boolean {
  if (!url) return false;
  if (url.startsWith('data:image/jpeg;base64,') || url.startsWith('data:image/png;base64,') || url.startsWith('data:image/webp;base64,')) {
    return true;
  }
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function generateAffiliateCode(name: string): string {
  const prefix = name.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5) || 'SFA';
  const rand = Math.random().toString(36).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
  return `${prefix}-${rand}`;
}

export function friendlyFirestoreMessage(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('permission-denied') || msg.includes('Missing or insufficient permissions')) {
    return 'You do not have permission for this action. Please sign in or check your workspace role.';
  }
  if (msg.includes('auth/operation-not-allowed')) {
    return 'This sign-in method is not enabled yet in Firebase Console. Use Google Sign-In or enable Email/Password in Firebase Authentication settings.';
  }
  if (msg.includes('auth/invalid-credential') || msg.includes('auth/wrong-password') || msg.includes('auth/user-not-found')) {
    return 'Incorrect email or password. Please try again or reset your password.';
  }
  if (msg.includes('auth/email-already-in-use')) {
    return 'An account with this email already exists. Please sign in instead.';
  }
  if (msg.includes('auth/popup-closed-by-user')) {
    return 'Sign-in window was closed before finishing.';
  }
  if (msg.includes('Quota exceeded')) {
    return 'Database daily quota has been temporarily reached. Please try again after reset.';
  }
  return msg.length > 180 ? 'An unexpected error occurred. Please try again.' : msg;
}
