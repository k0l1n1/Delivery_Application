// This test creates real tickets. Only run against an isolated Supabase test stack.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
assert.equal(new URL(url).hostname, '127.0.0.1');
const db = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});
async function ok(operation) {
  const { data, error } = await operation;
  if (error) throw new Error(error.message);
  return data;
}
const base = 'http://127.0.0.1:3792';
const server = spawn(
  process.execPath,
  ['node_modules/next/dist/bin/next', 'start', '-H', '127.0.0.1', '-p', '3792'],
  { stdio: 'inherit' },
);
const browser = await chromium.launch();
try {
  for (let i = 0; i < 40; i++) {
    if (
      await fetch(base + '/api/health')
        .then((r) => r.ok)
        .catch(() => false)
    )
      break;
    await sleep(500);
  }
  assert.ok((await fetch(base + '/api/health')).ok);
  const outlet = await ok(
    db
      .from('restaurants')
      .insert({
        name: 'Campus',
        slug: randomUUID(),
        cover_image: '',
        address: 'Campus',
        minimum_order: 0,
        delivery_fee: 0,
      })
      .select()
      .single(),
  );
  const dish = await ok(
    db
      .from('food_items')
      .insert({
        name: 'Rice',
        restaurant_id: outlet.id,
        slug: randomUUID(),
        image_url: '',
        price: 1000,
        stock_count: 1,
      })
      .select()
      .single(),
  );
  async function account(role, route) {
    const email = randomUUID() + '@example.com',
      password = randomUUID() + 'Aa1!';
    const { user } = await ok(db.auth.admin.createUser({ email, password, email_confirm: true }));
    await ok(db.from('profiles').insert({ id: user.id, email, role, full_name: 'Integration' }));
    if (role === 'restaurant_owner')
      await ok(db.from('restaurant_users').insert({ user_id: user.id, restaurant_id: outlet.id }));
    if (role === 'delivery_partner')
      await ok(db.from('delivery_partners').insert({ user_id: user.id }));
    const page = await browser.newPage({ baseURL: base });
    page.setDefaultTimeout(20000);
    await page.goto('/auth/login');
    await page.getByLabel('Email address or mobile number').fill(email);
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.locator('button[type=submit]').click();
    await page.waitForURL(base + route);
    const session = await (await page.request.get('/api/auth/profile')).json();
    assert.equal(session.profile.role, role);
    return page;
  }
  const customer = await account('customer', '/');
  const kitchen = await account('restaurant_owner', '/restaurant/dashboard');
  const courier = await account('delivery_partner', '/delivery/dashboard');
  async function post(page, data) {
    const response = await page.request.post('/api/orders', { data });
    const json = await response.json();
    assert.ok(response.ok(), json.error);
    return json;
  }
  const requestId = randomUUID();
  const payload = {
    action: 'create',
    requestId,
    order: {
      restaurant_id: outlet.id,
      customer_name: 'Integration',
      customer_phone: '9876543210',
      total_amount: 1050,
      special_instructions: 'Test desk',
      delivery_address: { building_name: 'Test Hall' },
      items: [{ food_item_id: dish.id, quantity: 1 }],
    },
  };
  const { order } = await post(customer, payload);
  assert.equal((await post(customer, payload)).order.id, order.id);
  await kitchen.reload();
  await kitchen
    .getByText('#' + order.order_number, { exact: false })
    .first()
    .waitFor();
  const advance = (page, status, code) =>
    post(page, { action: 'updateStatus', orderId: order.id, status, code });
  for (const stage of ['confirmed', 'preparing', 'ready']) await advance(kitchen, stage);
  await courier.reload();
  await courier
    .getByText('#' + order.order_number)
    .first()
    .waitFor();
  await advance(courier, 'out_for_delivery');
  const mine = async () => (await (await customer.request.get('/api/orders')).json()).orders[0];
  const code = (await mine()).handover_code;
  assert.match(code, /^\d{6}$/);
  await advance(courier, 'delivered', code);
  assert.equal((await mine()).status, 'delivered');
  console.log(
    'Real Auth, PostgREST, session cookies, kitchen, courier and customer lifecycle passed.',
  );
} finally {
  await browser.close();
  server.kill();
}
