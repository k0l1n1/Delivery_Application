import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';

const require = createRequire(import.meta.url);
const base = 'http://127.0.0.1:3786';
const server = spawn(
  process.execPath,
  [require.resolve('next/dist/bin/next'), 'start', '-H', '127.0.0.1', '-p', '3786'],
  { stdio: 'inherit' },
);
let browser;
try {
  for (let i = 0; i < 60; i++) {
    if (server.exitCode !== null) throw new Error('Test server failed to start');
    if (
      await fetch(base)
        .then((r) => r.ok)
        .catch(() => false)
    )
      break;
    await sleep(500);
  }
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, timeout: 120000 });
  const page = await browser.newPage({
    baseURL: base,
    viewport: { width: 390, height: 844 },
    reducedMotion: 'reduce',
  });
  page.setDefaultTimeout(60000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(page.url() + ' ' + e.message));
  await page.route('**/*', (route) =>
    route
      .request()
      .url()
      .startsWith(base + '/')
      ? route.continue()
      : route.abort(),
  );
  async function checkPage() {
    // Wait for the theme mount effect before axe injects scripts into the document.
    await page.waitForFunction(() => document.documentElement.style.colorScheme === 'light');
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      'Horizontal overflow',
    );
    if (!(await page.evaluate(() => !!window.axe)))
      await page.addScriptTag({ path: require.resolve('axe-core/axe.min.js') });
    const problems = await page.evaluate(async () =>
      (await window.axe.run()).violations.map((v) => [v.id, v.nodes.map((n) => n.target)]),
    );
    assert.deepEqual(problems, [], page.url() + ' ' + JSON.stringify(problems));
  }
  await page.goto('/');
  const add = page.getByRole('button', { name: /Add Char-grilled Chicken.*to cart/ });
  await add.waitFor();
  await checkPage();
  const search = page.getByRole('searchbox');
  await search.fill('xyz-nothing');
  await add.waitFor({ state: 'hidden' });
  await search.fill('seekh');
  await add.click();
  await page.locator('a[href="/cart"]').filter({ hasText: '1' }).first().click();
  await page.getByText('₹162.25', { exact: true }).first().waitFor();
  await page.reload();
  await page.getByText('₹162.25', { exact: true }).first().waitFor();
  await checkPage();
  await page.getByLabel('Increase quantity').click();
  await page.getByText('₹314.50', { exact: true }).first().waitFor();
  await page.getByLabel('Decrease quantity').click();
  await page.getByText('₹162.25', { exact: true }).first().waitFor();
  await page.goto('/checkout');
  await page.waitForURL('**/auth/login?redirect=**');
  await page.getByLabel('Password', { exact: true }).waitFor();
  await checkPage();
  for (const role of ['restaurant', 'delivery', 'admin']) {
    await page.goto('/' + role + '/dashboard');
    await page.waitForURL('**/auth/login?redirect=**');
    assert.equal(new URL(page.url()).searchParams.get('redirect'), '/' + role + '/dashboard');
  }
  assert.equal((await page.request.get('/api/orders')).status(), 401);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await page.getByRole('searchbox').waitFor();
  await checkPage();
  assert.equal((await page.request.get('/api/admin/report?day=2026-01-01')).status(), 403);
  console.log('Customer tests passed. Starting staff UI fixtures.');
  // Staff UI fixtures are isolated from the independent PostgreSQL integration tests.
  const sample = {
    id: 'k1',
    restaurant_id: 'millet-main',
    restaurant_name: 'MILLET CAFE',
    customer_name: 'Test Student',
    created_at: '2026-01-01T06:00:00Z',
    order_number: 'MC-A1',
    delivery_address: { building_name: 'Block A' },
    status: 'placed',
    subtotal_amount: 14500,
    delivery_fee: 1000,
    tax_amount: 725,
    discount_amount: 0,
    total_amount: 16225,
    items: [{ id: '1', food_name: 'Wrap', quantity: 1, selected_customizations: [] }],
  };
  let records = [sample, { ...sample, id: 'k2', order_number: 'MC-B2', status: 'delivered' }];
  await page.route('**/api/orders', (route) =>
    route.fulfill({ json: { orders: records, partner: null, outlets: ['millet-main'] } }),
  );
  async function staff(role, path) {
    await page.evaluate((role) => {
      localStorage.setItem(
        'millet_user_profile',
        JSON.stringify({
          id: 'demo-' + role,
          role,
          full_name: 'Demo Staff',
          email: 'staff@example.invalid',
        }),
      );
      localStorage.setItem('millet_user_role', role);
    }, role);
    await page.goto(path);
  }
  await staff('restaurant_owner', '/restaurant/dashboard');
  const ticket = page.getByText(/#MC-A1/).first();
  await ticket.waitFor();
  assert.equal(await page.getByText(/#MC-B2/).count(), 0);
  await page.getByRole('button', { name: /History 1/ }).click();
  await page
    .getByText(/#MC-B2/)
    .first()
    .waitFor();
  await page.getByRole('button', { name: /All active/ }).click();
  await page.getByLabel('Find ticket').fill('unknown');
  await page.getByText('No matching tickets').waitFor();
  await page.getByLabel('Find ticket').fill('Block A');
  await ticket.waitFor();
  records = [...records, {...sample,id:'k3',order_number:'MC-C3'}];
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await page.getByText('New kitchen ticket · MC-C3').waitFor();
  console.log('Kitchen sorting, history, filtering and incoming alert checks passed');
  await page.route('**/api/admin/report?*', (route) =>
    route.fulfill({ json: { orders: records } }),
  );
  await staff('admin', '/admin/dashboard');
  const report = page.locator('section').filter({ hasText: 'Daily report' });
  await report.getByText(/Wrap × 1/).waitFor();
  const downloading = page.waitForEvent('download');
  await report.getByRole('button', { name: 'Export CSV' }).click();
  const file = await downloading;
  const csv = await (await import('node:fs/promises')).readFile(await file.path(), 'utf8');
  assert.match(csv, /162\.25/);
  assert.doesNotMatch(csv, /Test Student|Block A/);
  assert.deepEqual(errors, []);
  console.log(
    'Browser checks passed: responsive layout, accessibility, search, cart totals, reload, sign-in redirects and API session requirement.',
  );
} finally {
  await browser?.close();
  server.kill();
}
