import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

function getAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return null;
  return createClient(url, serviceKey);
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET() {
  const supabase = getAdminClient();
  if (!supabase) {
    return NextResponse.json({ orders: [] });
  }

  try {
    const { data: ordersData, error } = await supabase
      .from('orders')
      .select('*, order_items(*), profiles(full_name), restaurants(name)')
      .order('created_at', { ascending: false });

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
      const { order } = body;
      if (!order || !UUID_REGEX.test(order.user_id) || !UUID_REGEX.test(order.restaurant_id)) {
        return NextResponse.json({ skipped: true });
      }

      const snapshot = {
        ...(order.delivery_address || {}),
        customer_name: order.customer_name || '',
        customer_phone: order.customer_phone || '',
        alternate_phone: order.alternate_phone || '',
        student_roll_no: order.student_roll_no || '',
      };

      const { data: insertedOrder, error: orderErr } = await supabase
        .from('orders')
        .insert({
          order_number: order.order_number,
          user_id: order.user_id,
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
      const { orderId, status } = body;
      const updatePayload: Record<string, unknown> = {
        status,
        updated_at: new Date().toISOString(),
      };
      if (status === 'delivered') {
        updatePayload.delivered_at = new Date().toISOString();
      }

      const col = UUID_REGEX.test(orderId) ? 'id' : 'order_number';
      await supabase.from('orders').update(updatePayload).eq(col, orderId);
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
