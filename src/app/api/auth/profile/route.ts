import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

function getAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return null;
  return createClient(url, serviceKey);
}

function getAnonClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return null;
  return createClient(url, anonKey);
}

export async function POST(req: NextRequest) {
  const supabase = getAdminClient();
  const anonClient = getAnonClient();
  if (!supabase || !anonClient) {
    return NextResponse.json({ error: 'Supabase not configured' }, { status: 500 });
  }

  try {
    const body = await req.json();
    const { action, email, phone, password, name, role = 'customer' } = body;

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

      if (!password) {
        return NextResponse.json({ error: 'Password is required.' }, { status: 400 });
      }

      const { error: authError } = await anonClient.auth.signInWithPassword({
        email: data.email,
        password,
      });

      if (authError) {
        return NextResponse.json(
          { error: 'Incorrect password. Please try again.' },
          { status: 401 }
        );
      }

      return NextResponse.json({ profile: data });
    }

    if (action === 'signup') {
      if (!name) {
        return NextResponse.json({ error: 'Full name is required.' }, { status: 400 });
      }
      if (!password || password.length < 6) {
        return NextResponse.json(
          { error: 'Password must be at least 6 characters.' },
          { status: 400 }
        );
      }

      const resolvedEmail = email || `${phone || Date.now()}@phone.milletcafe.local`;

      // Check if profile already exists
      const { data: existing } = await supabase
        .from('profiles')
        .select('id')
        .eq('email', resolvedEmail)
        .maybeSingle();

      if (existing) {
        return NextResponse.json(
          { error: 'An account with this email or phone already exists. Please sign in.' },
          { status: 409 }
        );
      }

      const { data: authData, error: authErr } = await supabase.auth.admin.createUser({
        email: resolvedEmail,
        password,
        email_confirm: true,
        user_metadata: { full_name: name, role },
      });

      if (authErr || !authData.user) {
        return NextResponse.json(
          { error: authErr?.message || 'Could not create auth user.' },
          { status: 400 }
        );
      }

      const { data, error } = await supabase
        .from('profiles')
        .insert({
          id: authData.user.id,
          email: resolvedEmail,
          phone: phone || null,
          full_name: name,
          role,
        })
        .select()
        .single();

      if (error) {
        await supabase.auth.admin.deleteUser(authData.user.id);
        return NextResponse.json({ error: error.message }, { status: 400 });
      }
      return NextResponse.json({ profile: data });
    }

    if (action === 'delete') {
      const { id } = body;
      if (!id) {
        return NextResponse.json({ error: 'User ID is required.' }, { status: 400 });
      }
      await supabase.from('profiles').delete().eq('id', id);
      await supabase.auth.admin.deleteUser(id).catch(() => {});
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
