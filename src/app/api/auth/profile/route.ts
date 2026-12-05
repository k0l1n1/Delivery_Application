import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

function getAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return null;
  return createClient(url, serviceKey);
}

export async function POST(req: NextRequest) {
  const supabase = getAdminClient();
  if (!supabase) {
    return NextResponse.json({ error: 'Supabase not configured' }, { status: 500 });
  }

  try {
    const body = await req.json();
    const { action, email, phone, name, role = 'customer' } = body;

    if (action === 'login') {
      let query = supabase.from('profiles').select('*');
      if (email) {
        query = query.eq('email', email);
      } else if (phone) {
        query = query.eq('phone', phone);
      } else {
        return NextResponse.json({ error: 'Email or phone is required.' }, { status: 400 });
      }

      const { data, error } = await query.maybeSingle();
      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
      if (!data) {
        return NextResponse.json(
          { error: 'No account found. Please create an account first.' },
          { status: 404 }
        );
      }
      return NextResponse.json({ profile: data });
    }

    if (action === 'signup') {
      if (!name) {
        return NextResponse.json({ error: 'Full name is required.' }, { status: 400 });
      }
      const { data, error } = await supabase
        .from('profiles')
        .insert({
          email: email || `${phone || Date.now()}@phone.milletcafe.local`,
          phone: phone || null,
          full_name: name,
          role,
        })
        .select()
        .single();

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 400 });
      }
      return NextResponse.json({ profile: data });
    }

    if (action === 'delete') {
      const { id } = body;
      if (!id) {
        return NextResponse.json({ error: 'User ID is required.' }, { status: 400 });
      }
      const { error } = await supabase.from('profiles').delete().eq('id', id);
      if (error) {
        return NextResponse.json({ error: error.message }, { status: 400 });
      }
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
