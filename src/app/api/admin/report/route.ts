import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { getSessionFromRequest } from '@/lib/server/session';
import { currentRole } from '@/lib/server/staff';

export async function GET(request: NextRequest) {
  const session = getSessionFromRequest(request);
  const fail = (status: number, message: string) =>
    NextResponse.json({ error: message }, { status });
  if (!session || session.role !== 'admin') return fail(403, 'Admin access required.');
  const day = request.nextUrl.searchParams.get('day') ?? '';
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(day) ||
    !Number.isFinite(Date.parse(day)) ||
    new Date(day).toISOString().slice(0, 10) !== day
  )
    return fail(400, 'Choose a valid date.');
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
    key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return fail(503, 'Database unavailable.');
  const db = createClient(url, key);
  if (!(await currentRole(db, session))) return fail(403, 'Admin access required.');
  const start = new Date(day + 'T00:00:00+05:30');
  const end = new Date(start.getTime() + 86400000);
  const orders = [];
  let total = 0;
  // Fetch the complete day even if the PostgREST row limit is below our page size.
  do {
    const { data, error, count } = await db
      .from('orders')
      .select(
        'id,restaurant_id,order_number,created_at,pickup,status,subtotal_amount,delivery_fee,tax_amount,discount_amount,total_amount,order_items(food_name,quantity)',
        { count: 'exact' },
      )
      .gte('created_at', start.toISOString())
      .lt('created_at', end.toISOString())
      .order('created_at')
      .order('id')
      .range(orders.length, orders.length + 499);
    if (error || count === null || !data || (!data.length && count > orders.length))
      return fail(503, 'Could not load all orders. Retry.');
    orders.push(...data.map(({ order_items, ...order }) => ({ ...order, items: order_items })));
    total = count;
  } while (orders.length < total);
  return NextResponse.json({ orders }, { headers: { 'Cache-Control': 'private, no-store' } });
}
