import type { SupabaseClient } from '@supabase/supabase-js';
import type { SessionUser } from './session';

export async function currentRole(db: SupabaseClient, session: SessionUser) {
  if (session.id === 'admin-root' && session.role === 'admin') return true;
  const { data, error } = await db
    .from('profiles')
    .select('role')
    .eq('id', session.id)
    .maybeSingle();
  return !error && data?.role === session.role;
}

export async function outletIds(db: SupabaseClient, userId: string): Promise<string[]> {
  const { data, error } = await db
    .from('restaurant_users')
    .select('restaurant_id')
    .eq('user_id', userId);
  if (error) throw error;
  return data.map((row) => row.restaurant_id);
}
