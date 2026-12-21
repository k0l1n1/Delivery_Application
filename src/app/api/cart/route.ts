import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { getSessionFromRequest } from '@/lib/server/session';
import { enforceRateLimit } from '@/lib/server/rate-limit';

function getAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return null;
  return createClient(url, serviceKey);
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(req: NextRequest) {
  const session = getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: 'Sign in required.', cart: null }, { status: 401 });
  }
  if (!UUID_REGEX.test(session.id)) {
    return NextResponse.json({ cart: null });
  }

  const supabase = getAdminClient();
  if (!supabase) {
    return NextResponse.json({ error: 'Supabase not configured' }, { status: 500 });
  }

  try {
    const { data: cartRow, error: cartError } = await supabase
      .from('carts')
      .select('id, restaurant_id, updated_at')
      .eq('user_id', session.id)
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (cartError) {
      return NextResponse.json({ error: cartError.message }, { status: 500 });
    }

    if (!cartRow) {
      return NextResponse.json({ cart: null });
    }

    const { data: dbItems, error: itemsError } = await supabase
      .from('cart_items')
      .select('food_item_id, quantity, selected_customizations, item_price, total_price')
      .eq('cart_id', cartRow.id)
      .order('created_at', { ascending: true });

    if (itemsError) {
      return NextResponse.json({ error: itemsError.message }, { status: 500 });
    }

    return NextResponse.json({
      cart: {
        id: cartRow.id,
        restaurant_id: cartRow.restaurant_id,
        updated_at: cartRow.updated_at,
        items: dbItems || [],
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load cart.' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const rateLimited = enforceRateLimit(req, 'cart:sync', 120, 5 * 60 * 1000);
  if (rateLimited) return rateLimited;

  const session = getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: 'Sign in required.' }, { status: 401 });
  }
  if (!UUID_REGEX.test(session.id)) {
    return NextResponse.json({ skipped: true });
  }

  const supabase = getAdminClient();
  if (!supabase) {
    return NextResponse.json({ error: 'Supabase not configured' }, { status: 500 });
  }

  try {
    const body = await req.json();
    const restaurantId = typeof body?.restaurantId === 'string' ? body.restaurantId : null;
    const rawItems = Array.isArray(body?.items) ? body.items : [];

    if (rawItems.length === 0 || !restaurantId || !UUID_REGEX.test(restaurantId)) {
      const { error: delError } = await supabase.from('carts').delete().eq('user_id', session.id);
      if (delError) {
        return NextResponse.json({ error: delError.message }, { status: 500 });
      }
      return NextResponse.json({ ok: true, cleared: true });
    }

    const validItems = rawItems
      .filter(
        (it: Record<string, unknown>) =>
          it &&
          typeof it.food_item_id === 'string' &&
          UUID_REGEX.test(it.food_item_id) &&
          Number(it.quantity) > 0
      )
      .map((it: Record<string, unknown>) => {
        const qty = Math.max(1, Math.floor(Number(it.quantity)));
        const unitPrice = Math.max(0, Math.round(Number(it.unit_price ?? it.item_price ?? 0)));
        const customizations = Array.isArray(it.selected_customizations)
          ? it.selected_customizations
          : [];
        return {
          food_item_id: String(it.food_item_id),
          quantity: qty,
          selected_customizations: customizations,
          item_price: unitPrice,
          total_price: unitPrice * qty,
        };
      });

    if (validItems.length === 0) {
      await supabase.from('carts').delete().eq('user_id', session.id);
      return NextResponse.json({ ok: true, cleared: true });
    }

    const { data: existingCart, error: findError } = await supabase
      .from('carts')
      .select('id')
      .eq('user_id', session.id)
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (findError) {
      return NextResponse.json({ error: findError.message }, { status: 500 });
    }

    let cartId = existingCart?.id as string | undefined;
    const nowIso = new Date().toISOString();

    if (cartId) {
      const { error: updError } = await supabase
        .from('carts')
        .update({ restaurant_id: restaurantId, updated_at: nowIso })
        .eq('id', cartId);
      if (updError) {
        return NextResponse.json({ error: updError.message }, { status: 500 });
      }
    } else {
      const { data: insertedCart, error: insError } = await supabase
        .from('carts')
        .insert({ user_id: session.id, restaurant_id: restaurantId, updated_at: nowIso })
        .select('id')
        .single();
      if (insError || !insertedCart) {
        return NextResponse.json(
          { error: insError?.message || 'Could not create cart.' },
          { status: 500 }
        );
      }
      cartId = insertedCart.id;
    }

    const { error: clearItemsErr } = await supabase
      .from('cart_items')
      .delete()
      .eq('cart_id', cartId);
    if (clearItemsErr) {
      return NextResponse.json({ error: clearItemsErr.message }, { status: 500 });
    }

    const { error: insertItemsErr } = await supabase.from('cart_items').insert(
      validItems.map((it: Record<string, unknown>) => ({
        cart_id: cartId,
        ...it,
      }))
    );
    if (insertItemsErr) {
      return NextResponse.json({ error: insertItemsErr.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true, cartId, updatedAt: nowIso });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to save cart.' },
      { status: 500 }
    );
  }
}
