import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { getSessionFromRequest } from '@/lib/server/session';

function getAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return null;
  return createClient(url, serviceKey);
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const ALLOWED_STATUSES = new Set([
  'placed',
  'confirmed',
  'preparing',
  'ready',
  'out_for_delivery',
  'delivered',
  'cancelled',
]);

export async function GET(req: NextRequest) {
  const session = getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: 'Sign in required.', orders: [] }, { status: 401 });
  }

  const supabase = getAdminClient();
  if (!supabase) {
    return NextResponse.json({ orders: [] });
  }

  try {
    let query = supabase
      .from('orders')
      .select('*, order_items(*), profiles(full_name), restaurants(name)')
      .order('created_at', { ascending: false });

    if (session.role === 'customer') {
      if (!UUID_REGEX.test(session.id)) {
        return NextResponse.json({ orders: [] });
      }
      query = query.eq('user_id', session.id);
    } else if (
      session.role !== 'admin' &&
      session.role !== 'restaurant_owner' &&
      session.role !== 'delivery_partner'
    ) {
      return NextResponse.json({ error: 'Forbidden', orders: [] }, { status: 403 });
    }

    const { data: ordersData, error } = await query;

    if (error) {
      return NextResponse.json({ orders: [] });
    }

    const mapped = (ordersData || []).map((o: Record<string, unknown>) => {
      const snap = (o.delivery_address_snapshot || {}) as Record<string, unknown>;
      const profile = (o.profiles || {}) as Record<string, unknown>;
      const rest = (o.restaurants || {}) as Record<string, unknown>;
      return {
        ...o,
        delivery_address: snap,
        restaurant_name:
          (o.restaurant_name as string) ||
          (rest.name as string) ||
          'MILLET CAFE',
        customer_name:
          (o.customer_name as string) ||
          (snap.customer_name as string) ||
          (snap.full_name as string) ||
          (profile.full_name as string) ||
          'Customer',
        customer_phone:
          (o.customer_phone as string) ||
          (snap.customer_phone as string) ||
          (snap.phone as string) ||
          '',
        alternate_phone: (snap.alternate_phone as string) || '',
        student_roll_no:
          (o.student_roll_no as string) ||
          (snap.student_roll_no as string) ||
          '',
        items: o.order_items || [],
      };
    });

    return NextResponse.json({ orders: mapped });
  } catch {
    return NextResponse.json({ orders: [] });
  }
}

export async function POST(req: NextRequest) {
  const supabase = getAdminClient();
  if (!supabase) {
    return NextResponse.json({ error: 'Supabase not configured' }, { status: 500 });
  }

  try {
    const body = await req.json();
    const { action } = body;

    if (action === 'create') {
      const session = getSessionFromRequest(req);
      if (!session) {
        return NextResponse.json({ error: 'Please sign in to place an order.' }, { status: 401 });
      }

      const { order } = body;
      const targetUserId = UUID_REGEX.test(session.id) ? session.id : order?.user_id;
      if (!order || !UUID_REGEX.test(targetUserId) || !UUID_REGEX.test(order.restaurant_id)) {
        return NextResponse.json({ skipped: true });
      }

      const snapshot = {
        ...(order.delivery_address || {}),
        customer_name: order.customer_name || session.full_name || '',
        customer_phone: order.customer_phone || '',
        alternate_phone: order.alternate_phone || '',
        student_roll_no: order.student_roll_no || '',
      };

      const { data: insertedOrder, error: orderErr } = await supabase
        .from('orders')
        .insert({
          order_number: order.order_number,
          user_id: targetUserId,
          restaurant_id: order.restaurant_id,
          delivery_address_snapshot: snapshot,
          status: order.status || 'placed',
          subtotal_amount: order.subtotal_amount || 0,
          delivery_fee: order.delivery_fee || 0,
          tax_amount: order.tax_amount || 0,
          discount_amount: order.discount_amount || 0,
          total_amount: order.total_amount || 0,
          payment_method: order.payment_method || 'razorpay',
          payment_status: order.payment_status || 'completed',
          special_instructions: order.special_instructions || null,
        })
        .select()
        .single();

      if (orderErr || !insertedOrder) {
        return NextResponse.json({ error: orderErr?.message || 'Insert failed' }, { status: 400 });
      }

      if (Array.isArray(order.items) && order.items.length > 0) {
        const orderItems = order.items
          .filter((it: { food_item_id: string }) => UUID_REGEX.test(it.food_item_id))
          .map((it: { food_item_id: string; food_name: string; quantity: number; unit_price: number; total_price: number; selected_customizations?: unknown[] }) => ({
            order_id: insertedOrder.id,
            food_item_id: it.food_item_id,
            food_name: it.food_name,
            quantity: it.quantity,
            unit_price: it.unit_price,
            total_price: it.total_price,
            selected_customizations: it.selected_customizations || [],
          }));

        if (orderItems.length > 0) {
          await supabase.from('order_items').insert(orderItems);

          // Decrement item stock on server cleanly
          const qtyByItem = new Map<string, number>();
          for (const oi of orderItems) {
            qtyByItem.set(oi.food_item_id, (qtyByItem.get(oi.food_item_id) || 0) + oi.quantity);
          }

          for (const [foodItemId, qty] of qtyByItem.entries()) {
            const { data: foodRow } = await supabase
              .from('food_items')
              .select('*')
              .eq('id', foodItemId)
              .maybeSingle();
            if (!foodRow) continue;

            if (typeof foodRow.stock_count === 'number') {
              const nextStock = Math.max(0, foodRow.stock_count - qty);
              await supabase
                .from('food_items')
                .update({
                  stock_count: nextStock,
                  is_available: nextStock > 0 ? foodRow.is_available : false,
                })
                .eq('id', foodItemId);
            } else {
              const { data: stockCust } = await supabase
                .from('food_customizations')
                .select('id, options')
                .eq('food_item_id', foodItemId)
                .eq('name', '__stock__')
                .maybeSingle();

              const currentStock = stockCust?.options?.[0]?.stock_count;
              if (stockCust && typeof currentStock === 'number') {
                const nextStock = Math.max(0, currentStock - qty);
                await supabase
                  .from('food_customizations')
                  .update({ options: [{ stock_count: nextStock }] })
                  .eq('id', stockCust.id);
                if (nextStock <= 0) {
                  await supabase
                    .from('food_items')
                    .update({ is_available: false })
                    .eq('id', foodItemId);
                }
              }
            }
          }
        }
      }

      return NextResponse.json({
        order: {
          ...insertedOrder,
          delivery_address: insertedOrder.delivery_address_snapshot,
          items: order.items || [],
        },
      });
    }

    if (action === 'updateStatus') {
      const session = getSessionFromRequest(req);
      if (!session) {
        return NextResponse.json({ error: 'Sign in required.' }, { status: 401 });
      }

      const { orderId, status } = body;
      if (!orderId || !ALLOWED_STATUSES.has(status)) {
        return NextResponse.json({ error: 'Invalid order update.' }, { status: 400 });
      }

      const isStaff =
        session.role === 'admin' ||
        session.role === 'restaurant_owner' ||
        session.role === 'delivery_partner';

      if (!isStaff && !(session.role === 'customer' && status === 'cancelled')) {
        return NextResponse.json({ error: 'Staff authorization required.' }, { status: 403 });
      }

      const updatePayload: Record<string, unknown> = {
        status,
        updated_at: new Date().toISOString(),
      };
      if (status === 'delivered') {
        updatePayload.delivered_at = new Date().toISOString();
      }

      const col = UUID_REGEX.test(orderId) ? 'id' : 'order_number';
      let updateQuery = supabase.from('orders').update(updatePayload).eq(col, orderId);
      if (!isStaff) {
        updateQuery = updateQuery.eq('user_id', session.id);
      }
      await updateQuery;
      return NextResponse.json({ updated: true });
    }

    return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Server error' },
      { status: 500 }
    );
  }
}
