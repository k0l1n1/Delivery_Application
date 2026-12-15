import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { createClient } from '@supabase/supabase-js';
import {
  attachSessionCookie,
  clearSessionCookie,
  getSessionFromRequest,
} from '@/lib/server/session';
import { enforceRateLimit } from '@/lib/server/rate-limit';

function safeCompare(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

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

export async function GET(req: NextRequest) {
  const session = getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ authenticated: false, profile: null });
  }
  let avatarUrl = session.avatar_url;
  const supabase = getAdminClient();
  if (!avatarUrl && supabase && /^[0-9a-f-]{36}$/i.test(session.id)) {
    const { data } = await supabase
      .from('profiles')
      .select('avatar_url')
      .eq('id', session.id)
      .maybeSingle();
    if (data?.avatar_url) avatarUrl = data.avatar_url;
  }
  return NextResponse.json({
    authenticated: true,
    profile: {
      id: session.id,
      email: session.email,
      full_name: session.full_name,
      role: session.role,
      avatar_url: avatarUrl,
    },
  });
}

export async function POST(req: NextRequest) {
  const supabase = getAdminClient();
  const anonClient = getAnonClient();
  if (!supabase || !anonClient) {
    return NextResponse.json({ error: 'Supabase not configured' }, { status: 500 });
  }

  try {
    const body = await req.json();
    const { action, email, phone, username, password, name, role = 'customer' } = body;

    if (action === 'login') {
      const rateLimited = enforceRateLimit(req, 'auth:login', 15, 10 * 60 * 1000);
      if (rateLimited) return rateLimited;

      const configuredAdminUser = process.env.ADMIN_USERNAME?.trim();
      const configuredAdminPass = process.env.ADMIN_PASSWORD;

      if (username) {
        if (!configuredAdminUser || !configuredAdminPass) {
          return NextResponse.json(
            { error: 'Admin login is not configured on the server.' },
            { status: 500 }
          );
        }
        if (!password) {
          return NextResponse.json({ error: 'Password is required.' }, { status: 400 });
        }
        const userOk = safeCompare(String(username).trim().toLowerCase(), configuredAdminUser.toLowerCase());
        const passOk = safeCompare(String(password), configuredAdminPass);
        if (!userOk || !passOk) {
          return NextResponse.json(
            { error: 'Invalid admin username or password.' },
            { status: 401 }
          );
        }
        const adminProfile = {
          id: 'admin-root',
          email: `${configuredAdminUser}@milletcafe.local`,
          full_name: 'Admin',
          role: 'admin' as const,
          created_at: new Date().toISOString(),
        };
        const res = NextResponse.json({ profile: adminProfile });
        return attachSessionCookie(res, adminProfile, req);
      }

      let query = supabase.from('profiles').select('*');
      if (email) {
        query = query.ilike('email', String(email).trim());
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

      const res = NextResponse.json({ profile: data });
      return attachSessionCookie(
        res,
        {
          id: data.id,
          email: data.email,
          full_name: data.full_name,
          role: data.role,
          avatar_url: data.avatar_url || undefined,
        },
        req
      );
    }

    if (action === 'logout') {
      const res = NextResponse.json({ loggedOut: true });
      return clearSessionCookie(res, req);
    }

    if (action === 'oauth') {
      const rateLimited = enforceRateLimit(req, 'auth:oauth', 20, 10 * 60 * 1000);
      if (rateLimited) return rateLimited;
      const { accessToken } = body;
      if (!accessToken) {
        return NextResponse.json({ error: 'OAuth session token is required.' }, { status: 400 });
      }

      const { data: authUserRes, error: authUserErr } = await supabase.auth.getUser(accessToken);
      const authUser = authUserRes?.user;
      if (authUserErr || !authUser?.email) {
        return NextResponse.json({ error: 'Could not verify Google account.' }, { status: 401 });
      }

      const googleAvatar =
        authUser.user_metadata?.avatar_url ||
        authUser.user_metadata?.picture ||
        undefined;

      const { data: existingProfile } = await supabase
        .from('profiles')
        .select('*')
        .ilike('email', authUser.email)
        .maybeSingle();

      if (existingProfile) {
        let resolvedAvatar = existingProfile.avatar_url || googleAvatar;
        if (googleAvatar && existingProfile.avatar_url !== googleAvatar) {
          await supabase
            .from('profiles')
            .update({ avatar_url: googleAvatar })
            .eq('id', existingProfile.id);
          resolvedAvatar = googleAvatar;
        }
        const profileWithAvatar = {
          ...existingProfile,
          avatar_url: resolvedAvatar,
        };
        const res = NextResponse.json({ profile: profileWithAvatar });
        return attachSessionCookie(
          res,
          {
            id: existingProfile.id,
            email: existingProfile.email,
            full_name: existingProfile.full_name,
            role: existingProfile.role,
            avatar_url: resolvedAvatar,
          },
          req
        );
      }

      const fullName =
        authUser.user_metadata?.full_name ||
        authUser.user_metadata?.name ||
        authUser.email.split('@')[0];

      const { data: createdProfile, error: createErr } = await supabase
        .from('profiles')
        .insert({
          id: authUser.id,
          email: authUser.email,
          phone: authUser.phone || null,
          full_name: fullName,
          avatar_url: googleAvatar || null,
          role: 'customer',
        })
        .select()
        .single();

      if (createErr) {
        return NextResponse.json({ error: createErr.message }, { status: 400 });
      }
      const res = NextResponse.json({ profile: createdProfile });
      return attachSessionCookie(
        res,
        {
          id: createdProfile.id,
          email: createdProfile.email,
          full_name: createdProfile.full_name,
          role: createdProfile.role,
          avatar_url: createdProfile.avatar_url || undefined,
        },
        req
      );
    }

    if (action === 'signup') {
      const rateLimited = enforceRateLimit(req, 'auth:signup', 10, 15 * 60 * 1000);
      if (rateLimited) return rateLimited;
      const assignedRole = 'customer';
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
        user_metadata: { full_name: name, role: assignedRole },
      });

      let authUserId = authData?.user?.id;
      if (authErr && authErr.message?.toLowerCase().includes('already')) {
        // Clean up orphan auth user if no profile exists
        const { data: { users } } = await supabase.auth.admin.listUsers();
        const orphan = (users || []).find((u) => u.email === resolvedEmail);
        if (orphan) {
          await supabase.auth.admin.deleteUser(orphan.id);
          const { data: retryData, error: retryErr } = await supabase.auth.admin.createUser({
            email: resolvedEmail,
            password,
            email_confirm: true,
            user_metadata: { full_name: name, role: assignedRole },
          });
          if (retryErr || !retryData.user) {
            return NextResponse.json(
              { error: retryErr?.message || 'Could not create auth user.' },
              { status: 400 }
            );
          }
          authUserId = retryData.user.id;
        }
      } else if (authErr || !authUserId) {
        return NextResponse.json(
          { error: authErr?.message || 'Could not create auth user.' },
          { status: 400 }
        );
      }

      const { data, error } = await supabase
        .from('profiles')
        .insert({
          id: authUserId,
          email: resolvedEmail,
          phone: phone || null,
          full_name: name,
          role: assignedRole,
        })
        .select()
        .single();

      if (error) {
        if (authUserId) await supabase.auth.admin.deleteUser(authUserId);
        return NextResponse.json({ error: error.message }, { status: 400 });
      }
      const res = NextResponse.json({ profile: data });
      return attachSessionCookie(
        res,
        {
          id: data.id,
          email: data.email,
          full_name: data.full_name,
          role: data.role,
          avatar_url: data.avatar_url || undefined,
        },
        req
      );
    }

    if (action === 'delete') {
      const rateLimited = enforceRateLimit(req, 'auth:delete', 5, 10 * 60 * 1000);
      if (rateLimited) return rateLimited;
      const session = getSessionFromRequest(req);
      if (!session) {
        return NextResponse.json({ error: 'Please sign in first.' }, { status: 401 });
      }

      const { id, email: reqEmail } = body;
      if (!id) {
        return NextResponse.json({ error: 'User ID is required.' }, { status: 400 });
      }
      if (id === 'admin-root') {
        return NextResponse.json({ error: 'Root admin account cannot be deleted.' }, { status: 403 });
      }
      if (session.role !== 'admin' && session.id !== id) {
        return NextResponse.json(
          { error: 'You are not allowed to delete another user account.' },
          { status: 403 }
        );
      }

      const { data: profileRow } = await supabase
        .from('profiles')
        .select('email, full_name')
        .eq('id', id)
        .maybeSingle();

      // Preserve orders for Admin Order Tracking by saving customer_name and reassigning to an archived placeholder profile
      const { data: existingOrders } = await supabase
        .from('orders')
        .select('id, delivery_address_snapshot')
        .eq('user_id', id);

      if (existingOrders && existingOrders.length > 0) {
        const archivedEmail = 'deleted-user@milletcafe.local';
        let { data: archivedProfile } = await supabase
          .from('profiles')
          .select('id')
          .eq('email', archivedEmail)
          .maybeSingle();

        if (!archivedProfile) {
          const { data: createdArchived } = await supabase
            .from('profiles')
            .insert({
              email: archivedEmail,
              full_name: 'Deleted Account',
              role: 'customer',
            })
            .select('id')
            .maybeSingle();
          archivedProfile = createdArchived;
        }

        if (archivedProfile?.id) {
          for (const ord of existingOrders) {
            const snap = { ...((ord.delivery_address_snapshot || {}) as Record<string, unknown>) };
            const savedName = (snap.customer_name as string) || profileRow?.full_name || 'Customer';
            delete snap.customer_phone;
            delete snap.alternate_phone;
            delete snap.phone;
            delete snap.student_roll_no;
            await supabase
              .from('orders')
              .update({
                user_id: archivedProfile.id,
                delivery_address_snapshot: { ...snap, customer_name: savedName },
              })
              .eq('id', ord.id);
          }
        }
      }

      // Remove user-specific private rows
      await supabase.from('favorites').delete().eq('user_id', id);
      await supabase.from('reviews').delete().eq('user_id', id);
      await supabase.from('addresses').delete().eq('user_id', id);
      await supabase.from('carts').delete().eq('user_id', id);

      const { error: delProfileErr } = await supabase.from('profiles').delete().eq('id', id);
      if (delProfileErr) {
        return NextResponse.json({ error: delProfileErr.message }, { status: 400 });
      }

      await supabase.auth.admin.deleteUser(id).catch(() => {});
      const targetEmail = reqEmail || profileRow?.email;
      if (targetEmail) {
        const { data: { users } } = await supabase.auth.admin.listUsers();
        const authUser = (users || []).find((u) => u.email === targetEmail);
        if (authUser) {
          await supabase.auth.admin.deleteUser(authUser.id).catch(() => {});
        }
      }

      const res = NextResponse.json({ deleted: true });
      if (session.id === id) {
        clearSessionCookie(res, req);
      }
      return res;
    }

    return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Server error' },
      { status: 500 }
    );
  }
}
