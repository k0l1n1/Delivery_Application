import assert from 'node:assert/strict';
import test from 'node:test';
import { sessionKey } from '../src/lib/server/session-key.ts';

test('session keys require dedicated or private server credentials', (t) => {
  const jwt = role => 'header.' + Buffer.from(JSON.stringify({role})).toString('base64url') + '.' + 'x'.repeat(43);
  const env = { ADMIN_PASSWORD: 'password', NEXT_PUBLIC_SUPABASE_ANON_KEY: 'sb_publishable_example' };
  const previous = process.env;
  t.after(() => { process.env = previous; });
  process.env = env;
  for (const value of ['', 'sb_publishable_example', jwt('anon'), 'bad.key.value']) {
    env.SUPABASE_SERVICE_ROLE_KEY = value;
    assert.equal(sessionKey(), null);
  }
  env.SUPABASE_SERVICE_ROLE_KEY = jwt('service_role');
  const first = sessionKey();
  assert.equal(first.length, 32);
  assert.deepEqual(sessionKey(), first);
  env.SUPABASE_SERVICE_ROLE_KEY = 'sb_secret_' + 'a'.repeat(32);
  assert.equal(sessionKey().length, 32);
  assert.notDeepEqual(sessionKey(), first);
  env.NEXT_PUBLIC_SUPABASE_ANON_KEY = env.SUPABASE_SERVICE_ROLE_KEY;
  assert.equal(sessionKey(), null);
  env.SESSION_SECRET = 'explicit-key';
  assert.equal(sessionKey(), 'explicit-key');
});
