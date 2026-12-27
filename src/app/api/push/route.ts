import { NextRequest } from 'next/server';
import { z } from 'zod';
import { getSessionFromRequest } from '@/lib/server/session';
import { currentRole } from '@/lib/server/staff';
import { serviceDb } from '@/lib/server/push';
import { enforceRateLimit } from '@/lib/server/rate-limit';

async function change(req: NextRequest) {
  const session = getSessionFromRequest(req);
  if (!session || session.id === 'admin-root') return new Response(null, { status: 401 });
  const limit = enforceRateLimit(req, 'push:' + session.id, 30, 600000);
  if (limit) return limit;
  const db = serviceDb();
  if (!db || (!process.env.FIREBASE_SERVICE_ACCOUNT_JSON && req.method === 'POST'))
    return new Response(null, { status: 503 });
  if (!(await currentRole(db, session))) return new Response(null, { status: 403 });
  const input = z
    .object({ token: z.string().min(25).max(4096), platform: z.enum(['android', 'web']) })
    .safeParse(await req.json().catch(() => null));
  if (!input.success) return new Response(null, { status: 400 });
  const { error } =
    req.method === 'DELETE'
      ? await db
          .from('push_devices')
          .delete()
          .eq('user_id', session.id)
          .eq('token', input.data.token)
      : await db
          .from('push_devices')
          .upsert({ ...input.data, user_id: session.id, updated_at: new Date().toISOString() });
  return new Response(null, { status: error ? 503 : 204 });
}
export { change as POST, change as DELETE };
