import {after} from 'next/server';
import {notifyAfterCommit} from '@/lib/server/push';
import { createHash, randomInt } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { getSessionFromRequest } from '@/lib/server/session';
import { currentRole, outletIds } from '@/lib/server/staff';
import { enforceRateLimit } from '@/lib/server/rate-limit';
import { validatePhoneNumber, isPickupOrder } from '@/lib/utils';

const id = z.string().uuid();
const text = z.string().trim().max(200);
const phone = text.refine((value) => validatePhoneNumber(value).valid);
const checkout = z.object({
  requestId: id,
  couponCode: text.optional(),
  order: z.object({
    restaurant_id: id,
    customer_name: text.min(1),
    customer_phone: phone,
    alternate_phone: phone.optional(),
    student_roll_no: text.optional(),
    total_amount: z.number().int().nonnegative(),
    special_instructions: z.string().trim().max(1500).default(''),
    delivery_address: z.object({
      id: text.optional(),
      label: text.optional(),
      building_name: text.min(1),
      room_number: text.nullish(),
      floor: text.nullish(),
      block_wing: text.nullish(),
      street_address: text.nullish(),
      landmark: text.nullish(),
      city: text.nullish(),
    }),
    items: z
      .array(
        z.object({
          food_item_id: id,
          quantity: z.number().int().min(1).max(50),
          selected_customizations: z
            .array(z.object({ group_name: text.min(1), option_id: text.min(1) }))
            .max(50)
            .default([]),
        }),
      )
      .min(1)
      .max(100),
  }),
});
const transition = z.object({
  orderId: id,
  status: z.enum(['confirmed', 'preparing', 'ready', 'out_for_delivery', 'delivered', 'cancelled']),
  code: z
    .string()
    .regex(/^\d{6}$/)
    .optional(),
  reason: text.optional(),
});

function error(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}
const unavailable = () => error('Order service unavailable. Retry with the same bag.', 503);
function dbError(err: { code?: string; message: string }) {
  if (err.code === 'P0001') return error(err.message, 409);
  console.error('Order operation failed', err.code);
  return unavailable();
}

const selection = '*,order_items(*),restaurants(name,address)';
function present(row: Record<string, any>, role: string) {
  const {
    request_hash,
    request_id,
    handover_code,
    delivery_address_snapshot,
    restaurants,
    order_items,
    ...order
  } = row;
  const snap = delivery_address_snapshot || {};
  const outlet = { restaurant_name: restaurants?.name, restaurant_address: restaurants?.address };
  if (role === 'delivery_partner' && row.status !== 'out_for_delivery') {
    return {
      ...outlet,
      id: row.id,
      order_number: row.order_number,
      created_at: row.created_at,
      delivered_at: row.delivered_at,
      delivery_partner_id: row.delivery_partner_id,
      status: row.status,
      courier_fee: row.courier_fee,
      delivery_address: { building_name: snap.building_name },
      items: [],
    };
  }
  return {
    ...order,
    ...outlet,
    items: order_items,
    delivery_address: snap,
    customer_name: snap.customer_name,
    customer_phone: snap.customer_phone,
    alternate_phone: snap.alternate_phone,
    student_roll_no: snap.student_roll_no,
    handover_code: role === 'customer' ? handover_code : undefined,
  };
}

async function handle(req: NextRequest) {
  const session = getSessionFromRequest(req);
  if (!session) return error('Sign in required.', 401);
  const { id: user, role } = session;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
    key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return unavailable();
  const db = createClient(url, key);
  if (!(await currentRole(db, session))) return error('Account unavailable. Sign in again.', 403);
  if (req.method === 'GET') {
    let query = db
      .from('orders')
      .select(selection)
      .order('created_at', { ascending: false })
      .order('id');
    let outlets: string[] = [];
    let partner = null;
    if (role === 'customer') query = query.eq('user_id', user);
    else if (role === 'restaurant_owner') {
      outlets = await outletIds(db, user);
      if (!outlets.length) return error('Ask an administrator to assign your outlet.', 403);
      query = query.in('restaurant_id', outlets);
    } else if (role === 'delivery_partner') {
      const { data, error: err } = await db
        .from('delivery_partners')
        .select('id,is_available')
        .eq('user_id', user)
        .maybeSingle();
      if (err) return dbError(err);
      if (!data) return error('Ask an administrator to link your courier account.', 403);
      partner = data;
      query = query
        .eq('pickup', false)
        .or(
          'delivery_partner_id.eq.' +
            data.id +
            (data.is_available ? ',and(status.eq.ready,delivery_partner_id.is.null)' : ''),
        );
    } else if (role !== 'admin') return error('Forbidden', 403);
    const { data, error: err } = await query;
    if (err) return dbError(err);
    return NextResponse.json(
      { orders: data.map((row) => present(row, role)), partner, outlets },
      { headers: { 'Cache-Control': 'private, no-store' } },
    );
  }
  const body = await req.json().catch(() => null);
  const limited = enforceRateLimit(req, 'orders:' + user, 60, 600000);
  if (limited) return limited;
  if (body?.action === 'create') {
    if (role !== 'customer') return error('Use a customer account to place orders.', 403);
    const parsed = checkout.safeParse(body);
    if (!parsed.success)
      return error('Check your details and refresh the menu. Demo dishes cannot be ordered.');
    const { requestId, order, couponCode } = parsed.data;
    const pickup = order.delivery_address.id === 'pickup';
    if (
      pickup !== isPickupOrder(order) ||
      (pickup && order.delivery_address.label !== 'Restaurant Pickup')
    )
      return error('Invalid pickup location.');
    const {
      customer_name,
      customer_phone,
      alternate_phone,
      student_roll_no,
      delivery_address,
      ...rest
    } = order;
    const payload = {
      ...rest,
      couponCode: couponCode?.toUpperCase(),
      delivery_address: {
        ...delivery_address,
        customer_name,
        customer_phone,
        alternate_phone,
        student_roll_no,
      },
    };
    const { data, error: err } = await db.rpc('place_order', {
      p_user: user,
      p_request: requestId,
      p_order: payload,
      p_hash: createHash('sha256').update(JSON.stringify(payload)).digest('hex'),
      p_code: String(randomInt(100000, 1000000)),
    });
    if (err) return dbError(err);
    const saved = Array.isArray(data) ? data[0] : data;
    if (!saved?.id) return unavailable();
    after(notifyAfterCommit);
    const result = await db
      .from('orders')
      .select(selection)
      .eq('user_id', user)
      .eq('id', saved.id)
      .single();
    if (result.error || !result.data?.order_items?.length) return unavailable();
    return NextResponse.json({ order: present(result.data, role) });
  }
  if (
    body?.action === 'availability' &&
    role === 'delivery_partner' &&
    typeof body.available === 'boolean'
  ) {
    const { error: err } = await db
      .from('delivery_partners')
      .update({ is_available: body.available })
      .eq('user_id', user)
      .select('id')
      .single();
    if (err) return dbError(err);
    return NextResponse.json({ updated: true });
  }
  if (body?.action === 'updateStatus') {
    const input = transition.safeParse(body);
    if (!input.success) return error('Check the status and six-digit code.');
    const { orderId, status, code, reason } = input.data;
    if (code) {
      const throttled = enforceRateLimit(req, 'handover:' + orderId, 6, 300000);
      if (throttled) return throttled;
    }
    const { error: err } = await db.rpc('advance_order', {
      p_actor: user,
      p_role: role,
      p_id: orderId,
      p_status: status,
      p_code: code ?? null,
      p_reason: reason ?? null,
    });
    if (err) return dbError(err);
    after(notifyAfterCommit);
    return NextResponse.json({ updated: true });
  }
  return error('Invalid order operation.');
}
export async function GET(req: NextRequest) {
  try {
    return await handle(req);
  } catch {
    return unavailable();
  }
}
export const POST = GET;
