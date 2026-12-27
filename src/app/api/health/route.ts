import { sessionKey } from '@/lib/server/session-key';
import { serviceDb } from '@/lib/server/push';
export const dynamic = 'force-dynamic';
export async function GET() {
  const start = Date.now();
  let ready = false;
  try {
    const db = serviceDb();
    if (db && sessionKey() && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
      const signal = AbortSignal.timeout(4000);
      const checks = await Promise.all([
        db
          .from('orders')
          .select('id,request_id,pickup,cancellation_reason')
          .limit(1)
          .abortSignal(signal),
        db.from('push_queue').select('event_id').limit(1).abortSignal(signal),
        db.from('app_settings').select('id').limit(1).abortSignal(signal),
      ]);
      ready = checks.every((r) => !r.error);
    }
  } catch {
    ready = false;
  }
  const result = { ready, latencyMs: Date.now() - start };
  if (!ready) console.error(JSON.stringify({ event: 'readiness_failed', ...result }));
  return Response.json(result, {
    status: ready ? 200 : 503,
    headers: { 'Cache-Control': 'no-store' },
  });
}
