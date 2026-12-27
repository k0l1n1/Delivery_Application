import { dispatchPush } from '@/lib/server/push';
export async function POST(req: Request) {
  if (
    !process.env.CRON_SECRET ||
    req.headers.get('authorization') !== 'Bearer ' + process.env.CRON_SECRET
  )
    return new Response(null, { status: 401 });
  try {
    const result = await dispatchPush();
    return Response.json(result, { status: result.failed ? 503 : 200 });
  } catch {
    return Response.json({ error: 'Dispatch unavailable' }, { status: 503 });
  }
}
