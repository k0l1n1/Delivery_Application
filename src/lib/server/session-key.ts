import { hkdfSync } from 'node:crypto';

// Support deployments with a private Supabase key but no dedicated session key.
// Never sign with an anonymous API key, admin password or public default.
export function sessionKey(): string | Buffer | null {
  const configured = process.env.SESSION_SECRET?.trim();
  if (configured) return configured;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!key || key === process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim()) return null;
  if (!/^sb_secret_[A-Za-z0-9_-]{24,}$/.test(key)) {
    const parts = key.split('.');
    if (parts.length !== 3 || parts[2].length < 40) return null;
    try {
      const claims = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
      if (claims.role !== 'service_role') return null;
    } catch {
      return null;
    }
  }
  return Buffer.from(hkdfSync('sha256', key, 'millet-cafe', 'session-cookie-v1', 32));
}
