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

const ALLOWED_COLUMNS: Record<string, string[]> = {
  food_items: [
    'restaurant_id',
    'category_id',
    'name',
    'slug',
    'description',
    'price',
    'compare_at_price',
    'image_url',
    'is_veg',
    'is_available',
    'stock_count',
    'is_popular',
    'spice_level',
    'preparation_time_minutes',
  ],
  coupons: [
    'code',
    'description',
    'discount_type',
    'discount_value',
    'min_order_amount',
    'max_discount_amount',
    'valid_from',
    'valid_until',
    'usage_limit',
    'usage_count',
    'is_active',
  ],
  restaurants: [
    'name',
    'slug',
    'description',
    'cover_image',
    'logo_image',
    'rating',
    'rating_count',
    'delivery_time_min',
    'delivery_time_max',
    'delivery_fee',
    'minimum_order',
    'price_range',
    'address',
    'city',
    'latitude',
    'longitude',
    'is_active',
    'is_verified',
    'opening_time',
    'closing_time',
    'cuisines',
  ],
};

function sanitizePayload(table: string, raw: Record<string, unknown> = {}) {
  const allowed = new Set(ALLOWED_COLUMNS[table] || []);
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (allowed.has(k) && v !== undefined) {
      clean[k] = v;
    }
  }
  return clean;
}

export async function POST(req: NextRequest) {
  const rateLimited = enforceRateLimit(req, 'admin:menu', 120, 5 * 60 * 1000);
  if (rateLimited) return rateLimited;

  const session = getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: 'Sign in required.' }, { status: 401 });
  }

  const supabase = getAdminClient();
  if (!supabase) {
    return NextResponse.json({ error: 'Supabase not configured' }, { status: 500 });
  }

  try {
    const { table, action, id, payload } = await req.json();
    if (session.role !== 'admin' && !(session.role === 'restaurant_owner' && table === 'food_items')) {
      return NextResponse.json({ error: 'Staff authorization required.' }, { status: 403 });
    }
    if (!ALLOWED_COLUMNS[table]) {
      return NextResponse.json({ error: 'Invalid table' }, { status: 400 });
    }

    const rawPayload = (payload || {}) as Record<string, unknown>;
    const cleanPayload = sanitizePayload(table, rawPayload);

    // Resolve category_name -> category_id for food_items
    if (table === 'food_items' && typeof rawPayload.category_name === 'string' && rawPayload.category_name.trim()) {
      const catName = rawPayload.category_name.trim();
      const catSlug = catName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
      const { data: existingCat } = await supabase
        .from('food_categories')
        .select('id')
        .eq('slug', catSlug)
        .maybeSingle();

      if (existingCat?.id) {
        cleanPayload.category_id = existingCat.id;
      } else {
        const { data: newCat } = await supabase
          .from('food_categories')
          .insert({ name: catName, slug: catSlug, is_active: true })
          .select('id')
          .maybeSingle();
        if (newCat?.id) {
          cleanPayload.category_id = newCat.id;
        }
      }
    }

    // Ensure coupons.description is non-null on insert
    if (table === 'coupons' && action === 'insert' && !cleanPayload.description) {
      cleanPayload.description = `${cleanPayload.code || 'Promo'} discount`;
    }

    if (action === 'insert') {
      let { data, error } = await supabase.from(table).insert(cleanPayload).select().single();
      if (error && error.message?.includes('stock_count')) {
        const { stock_count: _sc, ...fallbackPayload } = cleanPayload;
        const retry = await supabase.from(table).insert(fallbackPayload).select().single();
        data = retry.data;
        error = retry.error;
        if (!error && data?.id && table === 'food_items' && rawPayload.stock_count !== undefined && rawPayload.stock_count !== null) {
          await supabase.from('food_customizations').insert({
            food_item_id: data.id,
            name: '__stock__',
            options: [{ stock_count: rawPayload.stock_count }],
          });
        }
      }
      if (error) return NextResponse.json({ error: error.message }, { status: 400 });
      return NextResponse.json({
        data: {
          ...data,
          ...(rawPayload.category_name ? { category_name: rawPayload.category_name } : {}),
          ...(rawPayload.stock_count !== undefined ? { stock_count: rawPayload.stock_count } : {}),
        },
      });
    }

    if (action === 'update') {
      if (!id) return NextResponse.json({ error: 'Missing id' }, { status: 400 });
      if (Object.keys(cleanPayload).length === 0) {
        return NextResponse.json({ data: rawPayload });
      }
      let { data, error } = await supabase.from(table).update(cleanPayload).eq('id', id).select().single();
      if (error && error.message?.includes('stock_count')) {
        const { stock_count: _sc, ...fallbackPayload } = cleanPayload;
        if (Object.keys(fallbackPayload).length > 0) {
          const retry = await supabase.from(table).update(fallbackPayload).eq('id', id).select().single();
          data = retry.data;
          error = retry.error;
        } else {
          const existing = await supabase.from(table).select('*').eq('id', id).single();
          data = existing.data;
          error = existing.error;
        }
        // Persist stock_count in food_customizations fallback table so all browsers/devices see it
        if (!error && table === 'food_items' && rawPayload.stock_count !== undefined) {
          await supabase.from('food_customizations').delete().eq('food_item_id', id).eq('name', '__stock__');
          if (rawPayload.stock_count !== null) {
            await supabase.from('food_customizations').insert({
              food_item_id: id,
              name: '__stock__',
              options: [{ stock_count: rawPayload.stock_count }],
            });
          }
        }
      }
      if (error) return NextResponse.json({ error: error.message }, { status: 400 });
      return NextResponse.json({
        data: {
          ...data,
          ...(rawPayload.category_name ? { category_name: rawPayload.category_name } : {}),
          ...(rawPayload.stock_count !== undefined ? { stock_count: rawPayload.stock_count } : {}),
        },
      });
    }

    if (action === 'delete') {
      if (!id) return NextResponse.json({ error: 'Missing id' }, { status: 400 });
      if (table === 'food_items') {
        await supabase.from('food_customizations').delete().eq('food_item_id', id).eq('name', '__stock__');
      }
      const { error } = await supabase.from(table).delete().eq('id', id);
      if (error) return NextResponse.json({ error: error.message }, { status: 400 });
      return NextResponse.json({ deleted: true });
    }

    return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Server error' },
      { status: 500 }
    );
  }
}
