import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import type { UserRole } from '@/types/database';

export const SESSION_COOKIE_NAME = 'millet_session';
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

export interface SessionUser {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  exp: number;
}

function getSigningSecret(): string {
  const configured = process.env.SESSION_SECRET?.trim();
  if (configured) return configured;
  const fallback = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || process.env.ADMIN_PASSWORD?.trim();
  if (fallback) {
    return crypto.createHash('sha256').update(`millet-session:${fallback}`).digest('hex');
  }
  return 'dev-insecure-fallback-change-me';
}

function signPayload(encodedPayload: string): string {
  return crypto
    .createHmac('sha256', getSigningSecret())
    .update(encodedPayload)
    .digest('base64url');
}

export function createSessionToken(user: Omit<SessionUser, 'exp'>): string {
  const payload: SessionUser = {
    ...user,
    exp: Date.now() + SESSION_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = signPayload(encoded);
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string | undefined | null): SessionUser | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, providedSig] = parts;
  if (!encoded || !providedSig) return null;

  const expectedSig = signPayload(encoded);
  const providedBuf = Buffer.from(providedSig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (providedBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(providedBuf, expectedBuf)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionUser;
    if (!parsed?.id || !parsed?.role || typeof parsed.exp !== 'number') return null;
    if (Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function getSessionFromRequest(req: NextRequest): SessionUser | null {
  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  return verifySessionToken(token);
}

function isHttpsRequest(req?: NextRequest): boolean {
  if (!req) return false;
  if (req.headers.get('x-forwarded-proto') === 'https') return true;
  return req.nextUrl?.protocol === 'https:';
}

export function attachSessionCookie(
  res: NextResponse,
  user: Omit<SessionUser, 'exp'>,
  req?: NextRequest
): NextResponse {
  const token = createSessionToken(user);
  res.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    secure: isHttpsRequest(req),
    maxAge: Math.floor(SESSION_TTL_MS / 1000),
  });
  return res;
}

export function clearSessionCookie(res: NextResponse, req?: NextRequest): NextResponse {
  res.cookies.set(SESSION_COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    secure: isHttpsRequest(req),
    maxAge: 0,
  });
  return res;
}

interface SignedPayloadBase {
  exp: number;
}

function createSignedToken<T extends object>(payload: T, ttlMs: number): string {
  const full = { ...payload, exp: Date.now() + ttlMs };
  const encoded = Buffer.from(JSON.stringify(full), 'utf8').toString('base64url');
  const sig = signPayload(encoded);
  return `${encoded}.${sig}`;
}

function verifySignedToken<T extends SignedPayloadBase>(token: string | undefined | null): T | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, providedSig] = parts;
  if (!encoded || !providedSig) return null;

  const expectedSig = signPayload(encoded);
  const providedBuf = Buffer.from(providedSig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (providedBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(providedBuf, expectedBuf)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as T;
    if (typeof parsed.exp !== 'number' || Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

export interface PaymentOrderProof {
  userId: string;
  razorpayOrderId: string;
  amount: number;
  exp: number;
}

export interface PaymentVerificationProof {
  userId: string;
  razorpayOrderId: string;
  razorpayPaymentId: string;
  amount: number;
  exp: number;
}

export function createPaymentOrderProof(data: Omit<PaymentOrderProof, 'exp'>): string {
  return createSignedToken(data, 1000 * 60 * 15);
}

export function verifyPaymentOrderProof(token: string | undefined | null): PaymentOrderProof | null {
  const parsed = verifySignedToken<PaymentOrderProof>(token);
  if (!parsed?.userId || !parsed?.razorpayOrderId || typeof parsed.amount !== 'number') return null;
  return parsed;
}

export function createPaymentVerificationProof(
  data: Omit<PaymentVerificationProof, 'exp'>
): string {
  return createSignedToken(data, 1000 * 60 * 10);
}

export function verifyPaymentVerificationProof(
  token: string | undefined | null
): PaymentVerificationProof | null {
  const parsed = verifySignedToken<PaymentVerificationProof>(token);
  if (
    !parsed?.userId ||
    !parsed?.razorpayOrderId ||
    !parsed?.razorpayPaymentId ||
    typeof parsed.amount !== 'number'
  ) {
    return null;
  }
  return parsed;
}
