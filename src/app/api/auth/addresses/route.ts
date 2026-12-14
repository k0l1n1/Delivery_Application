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

function mapRowToAddress(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    user_id: String(row.user_id),
    label: String(row.label || 'Delivery Location'),
    building_name: String(row.building_name || row.street_address || ''),
    block_wing: String(row.block_wing || ''),
    room_number: String(row.room_number || ''),
    floor: row.floor ? String(row.floor) : undefined,
    street_address: String(row.street_address || row.building_name || ''),
    landmark: row.landmark ? String(row.landmark) : undefined,
    is_default: Boolean(row.is_default),
  };
}

export async function GET(req: NextRequest) {
  const session = getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: 'Sign in required.', addresses: [] }, { status: 401 });
  }
  if (!UUID_REGEX.test(session.id)) {
    return NextResponse.json({ addresses: [] });
  }

  const supabase = getAdminClient();
  if (!supabase) {
    return NextResponse.json({ addresses: [] });
  }

  try {
    const { data, error } = await supabase
      .from('addresses')
      .select('*')
      .eq('user_id', session.id)
      .order('created_at', { ascending: false });

    if (error) {
      return NextResponse.json({ addresses: [] });
    }
    return NextResponse.json({
      addresses: (data || []).map((row) => mapRowToAddress(row as Record<string, unknown>)),
    });
  } catch {
    return NextResponse.json({ addresses: [] });
  }
}

export async function POST(req: NextRequest) {
  const rateLimited = enforceRateLimit(req, 'auth:addresses', 40, 10 * 60 * 1000);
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
    const { action, address, id } = body;

    if (action === 'setSingle' || action === 'add') {
      if (!address?.building_name) {
        return NextResponse.json({ error: 'Delivery location is required.' }, { status: 400 });
      }

      if (action === 'setSingle') {
        await supabase.from('addresses').delete().eq('user_id', session.id);
      } else if (address.is_default) {
        await supabase.from('addresses').update({ is_default: false }).eq('user_id', session.id);
      }

      const building = String(address.building_name).trim();
      const street = String(address.street_address || building);

      let { data, error } = await supabase
        .from('addresses')
        .insert({
          user_id: session.id,
          label: 'Other',
          building_name: building,
          block_wing: String(address.block_wing || ''),
          room_number: String(address.room_number || ''),
          floor: address.floor ? String(address.floor) : null,
          street_address: street,
          landmark: address.landmark ? String(address.landmark) : null,
          city: 'Campus',
          postal_code: '000000',
          is_default: action === 'setSingle' ? true : Boolean(address.is_default),
        })
        .select()
        .single();

      // Fallback if older addresses schema without campus columns is deployed
      if (error && (error.message?.includes('building_name') || error.message?.includes('column'))) {
        const retry = await supabase
          .from('addresses')
          .insert({
            user_id: session.id,
            label: 'Other',
            street_address: building,
            landmark: street !== building ? street : null,
            city: 'Campus',
            postal_code: '000000',
            is_default: action === 'setSingle' ? true : Boolean(address.is_default),
          })
          .select()
          .single();
        data = retry.data;
        error = retry.error;
      }

      if (error || !data) {
        return NextResponse.json({ error: error?.message || 'Could not save address.' }, { status: 400 });
      }
      return NextResponse.json({ address: mapRowToAddress(data as Record<string, unknown>) });
    }

    if (action === 'setDefault') {
      if (!id || !UUID_REGEX.test(id)) {
        return NextResponse.json({ updated: true });
      }
      await supabase.from('addresses').update({ is_default: false }).eq('user_id', session.id);
      await supabase
        .from('addresses')
        .update({ is_default: true })
        .eq('id', id)
        .eq('user_id', session.id);
      return NextResponse.json({ updated: true });
    }

    if (action === 'delete') {
      if (!id || !UUID_REGEX.test(id)) {
        return NextResponse.json({ deleted: true });
      }
      await supabase.from('addresses').delete().eq('id', id).eq('user_id', session.id);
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
