import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { getSessionFromRequest, verifyPaymentVerificationProof } from '@/lib/server/session';
import { enforceRateLimit } from '@/lib/server/rate-limit';
import { isPickupOrder } from '@/lib/utils';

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
      const rateLimited = enforceRateLimit(req, 'orders:create', 20, 10 * 60 * 1000);
      if (rateLimited) return rateLimited;
      const session = getSessionFromRequest(req);
      if (!session) {
        return NextResponse.json({ error: 'Please sign in to place an order.' }, { status: 401 });
      }

      const { order, couponCode, paymentVerificationToken } = body;
      const targetUserId = UUID_REGEX.test(session.id) ? session.id : order?.user_id;
      if (!order || !UUID_REGEX.test(targetUserId) || !UUID_REGEX.test(order.restaurant_id)) {
        return NextResponse.json({ skipped: true });
      }

      const paymentProof = verifyPaymentVerificationProof(paymentVerificationToken);
      if (!paymentProof || paymentProof.userId !== session.id) {
        return NextResponse.json(
          { error: 'Verified payment is required before placing an order.' },
          { status: 403 }
        );
      }

      const rawItems = Array.isArray(order.items) ? order.items : [];
      if (rawItems.length === 0) {
        return NextResponse.json({ error: 'Your bag is empty.' }, { status: 400 });
      }

      const { data: restaurantRow } = await supabase
        .from('restaurants')
        .select('*')
        .eq('id', order.restaurant_id)
        .maybeSingle();

      if (!restaurantRow || restaurantRow.is_active === false) {
        return NextResponse.json(
          { error: 'This restaurant outlet is currently unavailable.' },
          { status: 400 }
        );
      }

      const itemIds = Array.from(
        new Set(
          rawItems
            .map((it: { food_item_id?: string }) => it.food_item_id)
            .filter((id: unknown): id is string => typeof id === 'string' && UUID_REGEX.test(id))
        )
      );

      if (itemIds.length === 0 || itemIds.length !== new Set(rawItems.map((i: { food_item_id?: string }) => i.food_item_id)).size) {
        return NextResponse.json({ error: 'Invalid menu items in order.' }, { status: 400 });
      }

      const [{ data: foodRows }, { data: custRows }, { data: settingsRow }] = await Promise.all([
        supabase.from('food_items').select('*').in('id', itemIds),
        supabase.from('food_customizations').select('*').in('food_item_id', itemIds),
        supabase
          .from('food_categories')
          .select('description')
          .eq('slug', '__site_settings__')
          .maybeSingle(),
      ]);

      const foodMap = new Map<string, Record<string, unknown>>(
        (foodRows || []).map((f: Record<string, unknown>) => [String(f.id), f])
      );

      const stockFromCust = new Map<string, number>();
      const custOptionPriceMap = new Map<string, number>();
      for (const c of (custRows || []) as Array<{
        food_item_id: string;
        name: string;
        options?: Array<{ id?: string; stock_count?: number; price_in_paise?: number; price?: number }>;
      }>) {
        if (c.name === '__stock__' && typeof c.options?.[0]?.stock_count === 'number') {
          stockFromCust.set(c.food_item_id, c.options[0].stock_count);
          continue;
        }
        for (const opt of c.options || []) {
          if (opt.id) {
            const p = Math.max(0, Math.round(Number(opt.price_in_paise ?? opt.price ?? 0)));
            custOptionPriceMap.set(`${c.food_item_id}:${opt.id}`, p);
          }
        }
      }

      const totalQtyRequested = new Map<string, number>();
      let serverSubtotal = 0;
      const verifiedOrderItems: Array<{
        food_item_id: string;
        food_name: string;
        quantity: number;
        unit_price: number;
        total_price: number;
        selected_customizations: unknown[];
      }> = [];

      for (const rawItem of rawItems) {
        const foodId = String(rawItem.food_item_id || '');
        const qty = Math.round(Number(rawItem.quantity));
        if (!Number.isFinite(qty) || qty < 1 || qty > 50) {
          return NextResponse.json({ error: 'Invalid item quantity.' }, { status: 400 });
        }

        const foodRow = foodMap.get(foodId);
        if (!foodRow) {
          return NextResponse.json({ error: 'A selected dish is no longer on the menu.' }, { status: 400 });
        }
        if (foodRow.is_available === false) {
          return NextResponse.json(
            { error: `"${String(foodRow.name)}" is currently sold out.` },
            { status: 409 }
          );
        }

        const nextQtySum = (totalQtyRequested.get(foodId) || 0) + qty;
        totalQtyRequested.set(foodId, nextQtySum);

        const availableStock =
          typeof foodRow.stock_count === 'number'
            ? foodRow.stock_count
            : stockFromCust.get(foodId);
        if (typeof availableStock === 'number' && nextQtySum > availableStock) {
          return NextResponse.json(
            { error: `Only ${availableStock} left for "${String(foodRow.name)}".` },
            { status: 409 }
          );
        }

        const basePrice = Math.max(0, Math.round(Number(foodRow.price || 0)));
        const selectedCusts = Array.isArray(rawItem.selected_customizations)
          ? rawItem.selected_customizations
          : [];
        let custTotal = 0;
        const sanitizedCusts: Array<Record<string, unknown>> = [];
        for (const c of selectedCusts) {
          const optId = c?.option_id ? String(c.option_id) : '';
          const verifiedOptPrice = optId ? custOptionPriceMap.get(`${foodId}:${optId}`) ?? 0 : 0;
          custTotal += verifiedOptPrice;
          sanitizedCusts.push({
            group_name: String(c?.group_name || ''),
            option_id: optId,
            option_name: String(c?.option_name || ''),
            price_in_paise: verifiedOptPrice,
          });
        }

        const unitPrice = basePrice + custTotal;
        const lineTotal = unitPrice * qty;
        serverSubtotal += lineTotal;

        verifiedOrderItems.push({
          food_item_id: foodId,
          food_name: String(foodRow.name),
          quantity: qty,
          unit_price: unitPrice,
          total_price: lineTotal,
          selected_customizations: sanitizedCusts,
        });
      }

      const minOrder = Number(restaurantRow.minimum_order || 0);
      if (minOrder > 0 && serverSubtotal < minOrder) {
        return NextResponse.json(
          { error: `Minimum order amount is ₹${Math.round(minOrder / 100)}.` },
          { status: 400 }
        );
      }

      let serverDeliveryFee = 0;
      const pickup = isPickupOrder(order);
      if (!pickup) {
        let parsedSettings: {
          deliveryLocations?: string[];
          locationFees?: Record<string, number>;
        } = {};
        try {
          if (settingsRow?.description) {
            parsedSettings = JSON.parse(settingsRow.description);
          }
        } catch {}

        const locName = String(order.delivery_address?.building_name || '').trim();
        if (
          Array.isArray(parsedSettings.deliveryLocations) &&
          parsedSettings.deliveryLocations.length > 0 &&
          !parsedSettings.deliveryLocations.includes(locName)
        ) {
          return NextResponse.json(
            { error: 'Please select a valid campus delivery location.' },
            { status: 400 }
          );
        }

        const fallbackFee =
          serverSubtotal >= 150000 ? 0 : Math.max(0, Number(restaurantRow.delivery_fee ?? 0));
        if (
          locName &&
          parsedSettings.locationFees &&
          typeof parsedSettings.locationFees[locName] === 'number'
        ) {
          serverDeliveryFee = Math.max(0, Math.round(parsedSettings.locationFees[locName]));
        } else {
          serverDeliveryFee = fallbackFee;
        }
      }

      const serverTaxAmount = Math.round(serverSubtotal * 0.05);

      let serverDiscountAmount = 0;
      const cleanCouponCode =
        typeof couponCode === 'string' && couponCode.trim() ? couponCode.trim().toUpperCase() : '';
      if (cleanCouponCode) {
        const { data: couponRow } = await supabase
          .from('coupons')
          .select('*')
          .eq('code', cleanCouponCode)
          .eq('is_active', true)
          .maybeSingle();

        if (!couponRow) {
          return NextResponse.json({ error: 'Coupon is invalid or expired.' }, { status: 400 });
        }
        if (serverSubtotal < Number(couponRow.min_order_amount || 0)) {
          return NextResponse.json(
            { error: `Order must be at least ₹${Math.round(Number(couponRow.min_order_amount) / 100)} to use this coupon.` },
            { status: 400 }
          );
        }
        if (couponRow.discount_type === 'percentage') {
          const pctDiscount = Math.round((serverSubtotal * Number(couponRow.discount_value || 0)) / 100);
          serverDiscountAmount = couponRow.max_discount_amount
            ? Math.min(pctDiscount, Number(couponRow.max_discount_amount))
            : pctDiscount;
        } else {
          serverDiscountAmount = Math.max(0, Number(couponRow.discount_value || 0));
        }
      }

      const serverTotalAmount = Math.max(
        0,
        serverSubtotal + serverDeliveryFee + serverTaxAmount - serverDiscountAmount
      );

      if (paymentProof.amount !== serverTotalAmount) {
        return NextResponse.json(
          { error: 'Price changed or did not match verified payment amount. Please refresh and try again.' },
          { status: 400 }
        );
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
          status: 'placed',
          subtotal_amount: serverSubtotal,
          delivery_fee: serverDeliveryFee,
          tax_amount: serverTaxAmount,
          discount_amount: serverDiscountAmount,
          total_amount: serverTotalAmount,
          payment_method: order.payment_method === 'cod' ? 'cod' : 'razorpay',
          payment_status: 'completed',
          special_instructions: order.special_instructions || null,
        })
        .select()
        .single();

      if (orderErr || !insertedOrder) {
        return NextResponse.json({ error: orderErr?.message || 'Insert failed' }, { status: 400 });
      }

      if (verifiedOrderItems.length > 0) {
        const orderItems = verifiedOrderItems.map((it) => ({
          order_id: insertedOrder.id,
          food_item_id: it.food_item_id,
          food_name: it.food_name,
          quantity: it.quantity,
          unit_price: it.unit_price,
          total_price: it.total_price,
          selected_customizations: it.selected_customizations,
        }));

        await supabase.from('order_items').insert(orderItems);

        // Decrement item stock on server cleanly
        for (const [foodItemId, qty] of totalQtyRequested.entries()) {
          const foodRow = foodMap.get(foodItemId);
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

      return NextResponse.json({
        order: {
          ...insertedOrder,
          delivery_address: insertedOrder.delivery_address_snapshot,
          restaurant_name: restaurantRow.name || order.restaurant_name || 'MILLET CAFE',
          customer_name: snapshot.customer_name || 'Customer',
          customer_phone: snapshot.customer_phone || '',
          alternate_phone: snapshot.alternate_phone || '',
          student_roll_no: snapshot.student_roll_no || '',
          items: verifiedOrderItems.map((vi, idx) => ({
            id: `oi-${idx}`,
            order_id: insertedOrder.id,
            ...vi,
          })),
        },
      });
    }

    if (action === 'updateStatus') {
      const rateLimited = enforceRateLimit(req, 'orders:status', 60, 5 * 60 * 1000);
      if (rateLimited) return rateLimited;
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
