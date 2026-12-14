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

const SETTINGS_SLUG = '__site_settings__';

export async function GET() {
  const supabase = getAdminClient();
  if (!supabase) {
    return NextResponse.json({ settings: null });
  }

  try {
    const { data, error } = await supabase
      .from('food_categories')
      .select('description')
      .eq('slug', SETTINGS_SLUG)
      .maybeSingle();

    if (error || !data?.description) {
      return NextResponse.json({ settings: null });
    }

    const parsed = JSON.parse(data.description);
    return NextResponse.json({ settings: parsed });
  } catch {
    return NextResponse.json({ settings: null });
  }
}

export async function POST(req: NextRequest) {
  const rateLimited = enforceRateLimit(req, 'admin:settings', 120, 5 * 60 * 1000);
  if (rateLimited) return rateLimited;

  const session = getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: 'Sign in required.' }, { status: 401 });
  }
  if (session.role !== 'admin') {
    return NextResponse.json({ error: 'Admin access required.' }, { status: 403 });
  }

  const supabase = getAdminClient();
  if (!supabase) {
    return NextResponse.json({ error: 'Supabase not configured' }, { status: 500 });
  }

  try {
    const { settings } = await req.json();
    if (!settings || typeof settings !== 'object') {
      return NextResponse.json({ error: 'Invalid settings payload' }, { status: 400 });
    }

    const { error } = await supabase.from('food_categories').upsert(
      {
        name: SETTINGS_SLUG,
        slug: SETTINGS_SLUG,
        description: JSON.stringify(settings),
        is_active: false,
      },
      { onConflict: 'slug' }
    );

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ settings });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Server error' },
      { status: 500 }
    );
  }
}
