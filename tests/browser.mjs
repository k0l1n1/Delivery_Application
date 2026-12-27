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
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/*', (route) =>
    route
      .request()
      .url()
      .startsWith(base + '/')
      ? route.continue()
      : route.abort(),
  );
  async function checkPage() {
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
  assert.deepEqual(errors, []);
  console.log(
    'Browser checks passed: responsive layout, accessibility, search, cart totals, reload, sign-in redirects and API session requirement.',
  );
} finally {
  await browser?.close();
  server.kill();
}
