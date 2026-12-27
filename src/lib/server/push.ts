import 'server-only';
import { createClient } from '@supabase/supabase-js';
import { GoogleAuth } from 'google-auth-library';

export function serviceDb() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
    key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return url && key ? createClient(url, key, { auth: { persistSession: false } }) : null;
}
type Job = {
  event_id: number;
  token: string;
  recipient: string;
  audience: string;
  status: string;
  platform: string;
};
export async function dispatchPush() {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  const db = serviceDb();
  if (!raw || !db) throw new Error('Push unavailable');
  const credentials = JSON.parse(raw);
  const auth = new GoogleAuth({
    credentials,
    scopes: ['https://www.googleapis.com/auth/firebase.messaging'],
  });
  const bearer = await auth.getAccessToken();
  if (!bearer) throw new Error('Push authorization failed');
  const { data, error } = await db.rpc('claim_notices');
  if (error) throw new Error('Push queue unavailable');
  const jobs: Job[] = data ?? [];
  const results = await Promise.allSettled(
    jobs.map(async (job) => {
      const body =
        job.audience === 'delivery_partner'
          ? 'A delivery is ready for pickup.'
          : job.audience === 'restaurant_owner'
            ? job.status === 'placed'
              ? 'New kitchen ticket.'
              : 'A ticket was cancelled.'
            : 'Your order status changed. Open the app for details.';
      const message = {
        token: job.token,
        notification: { title: 'Millet Cafe', body },
        android: { ttl: '600s' },
        webpush: { headers: { TTL: '600' } },
      };
      const res = await fetch(
        'https://fcm.googleapis.com/v1/projects/' +
          encodeURIComponent(credentials.project_id) +
          '/messages:send',
        {
          method: 'POST',
          headers: { Authorization: 'Bearer ' + bearer, 'Content-Type': 'application/json' },
          body: JSON.stringify({ message }),
          signal: AbortSignal.timeout(8000),
        },
      );
      if (!res.ok) {
        const result = await res.json();
        if (
          !result.error?.details?.some((d: { errorCode: string }) => d.errorCode === 'UNREGISTERED')
        )
          throw new Error('Push rejected');
        const removed = await db
          .from('push_devices')
          .delete()
          .eq('token', job.token)
          .eq('user_id', job.recipient);
        if (removed.error) throw new Error('Device removal failed');
        return;
      }
      const ack = await db
        .from('push_queue')
        .delete()
        .eq('event_id', job.event_id)
        .eq('token', job.token);
      if (ack.error) throw new Error('Push acknowledgement failed');
    }),
  );
  const failed = results.filter((r) => r.status === 'rejected').length;
  if (failed) console.error(JSON.stringify({ event: 'push_failed', failed }));
  return { claimed: jobs.length, failed };
}
export async function notifyAfterCommit() {
  if (!process.env.FIREBASE_SERVICE_ACCOUNT_JSON) return;
  try {
    await dispatchPush();
  } catch {
    console.error('push_dispatch_unavailable');
  }
}
