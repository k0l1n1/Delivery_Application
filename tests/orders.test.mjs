import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID as uuid } from 'node:crypto';
import pg from 'pg';

test('database order lifecycle', async (t) => {
  assert.ok(process.env.TEST_DATABASE_URL, 'Use a disposable PostgreSQL database');
  const pool = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL });
  const query = async (sql, params) => (await pool.query(sql, params)).rows[0];
  const customer = uuid(),
    restaurant = uuid(),
    food = uuid(),
    owner = uuid(),
    a = uuid(),
    b = uuid();
  const promo = uuid().toUpperCase();
  t.after(() => pool.end());
  for (const [id, role] of [
    [customer, 'customer'],
    [owner, 'restaurant_owner'],
    [a, 'delivery_partner'],
    [b, 'delivery_partner'],
  ]) {
    await query("insert into profiles(id,email,role,full_name) values($1,$2,$3,'Test')", [
      id,
      id + '@example.invalid',
      role,
    ]);
  }
  await query(
    "insert into restaurants(id,name,slug,cover_image,address,minimum_order,delivery_fee) values($1,'Test',$2,'','',0,0)",
    [restaurant, restaurant],
  );
  await query(
    "insert into food_items(id,restaurant_id,name,slug,image_url,price,stock_count) values($1,$2,'Rice','rice','',1000,1)",
    [food, restaurant],
  );
  await query(
    "insert into coupons(code,description,discount_type,discount_value,min_order_amount,usage_limit) values($1,'Test','flat',50,0,1)",
    [promo],
  );
  await query('insert into delivery_partners(user_id) values($1),($2)', [a, b]);
  const order = {
    restaurant_id: restaurant,
    delivery_address: { building_name: 'Block A' },
    special_instructions: 'Desk 1',
    couponCode: promo,
    total_amount: 1000,
    items: [{ food_item_id: food, quantity: 1, selected_customizations: [] }],
  };
  const place = (key = uuid(), overrides = {}) =>
    query("select * from place_order($1,$2,$3,$4,'123456')", [
      customer,
      key,
      JSON.stringify(overrides),
      { ...order, ...overrides },
    ]);
  const stock = async () =>
    (await query('select stock_count from food_items where id=$1', [food])).stock_count;
  const change = (id, actor, role, status, code = null) =>
    query('select advance_order($1,$2,$3,$4,$5,null)', [id, actor, role, status, code]);
  const kitchen = (id, status) => change(id, owner, 'restaurant_owner', status);
  await t.test('invalid replacement preserves existing cart', async () => {
    const replace = (qty) =>
      query('select replace_cart($1,$2,$3) as id', [
        customer,
        restaurant,
        JSON.stringify([
          { food_item_id: food, quantity: qty, item_price: 1000, total_price: qty * 1000 },
        ]),
      ]);
    const { id } = await replace(1);
    await assert.rejects(replace(0), /quantity/);
    assert.equal(
      (await query('select quantity from cart_items where cart_id=$1', [id])).quantity,
      1,
    );
  });
  await t.test('closing schedule blocks new tickets without charging stock', async () => {
    await query(
      "update restaurants set enforce_hours=true,opening_time=(now() at time zone 'Asia/Kolkata'+interval '1 hour')::time,closing_time=(now() at time zone 'Asia/Kolkata'+interval '2 hours')::time where id=$1",
      [restaurant],
    );
    await assert.rejects(place(), /closed/);
    assert.equal(await stock(), 1);
    await query('update restaurants set enforce_hours=false where id=$1', [restaurant]);
  });
  await t.test('menu options come from the catalog', async () => {
    await query(
      "insert into food_customizations(food_item_id,name,is_required,options) values($1,'Size',true,$2)",
      [food, JSON.stringify([{ id: 'large', name: 'Large', price: 100 }])],
    );
    await assert.rejects(place(), /required menu/);
    const selected_customizations = [{ group_name: 'Size', option_id: 'large' }];
    const saved = await place(uuid(), {
      items: [{ food_item_id: food, quantity: 1, selected_customizations }],
      total_amount: 1105,
    });
    assert.ok(saved.estimated_delivery_time);
    await change(saved.id, customer, 'customer', 'cancelled');
    await query('delete from food_customizations where food_item_id=$1', [food]);
  });
  await t.test('price mismatch rolls back stock and redemption', async () => {
    await assert.rejects(place(uuid(), { total_amount: 1 }), /Prices changed/);
    assert.equal(await stock(), 1);
    assert.equal(
      (await query('select usage_count from coupons where code=$1', [promo])).usage_count,
      0,
    );
  });
  await query(
    "insert into push_devices(user_id,token,platform) values($1,$2,'web'),($3,$4,'android')",
    [customer, uuid(), a, uuid()],
  );
  const key = uuid();
  const [one, two] = await Promise.all([place(key), place(key)]);
  await t.test('simultaneous retry creates one ticket', async () => {
    assert.equal(one.id, two.id);
    assert.equal(await stock(), 0);
    await assert.rejects(place(key, { total_amount: 2 }), /request changed/);
    await assert.rejects(kitchen(one.id, 'confirmed'), /outlet/);
    await assert.rejects(change(one.id, a, 'customer', 'cancelled'), /Cancellation/);
    await change(one.id, customer, 'customer', 'cancelled');
    await assert.rejects(change(one.id, customer, 'customer', 'cancelled'), /closed/);
    assert.equal(await stock(), 1);
  });
  await query('insert into restaurant_users(user_id,restaurant_id) values($1,$2)', [
    owner,
    restaurant,
  ]);
  const results = await Promise.allSettled([place(), place()]);
  assert.equal(results.filter((x) => x.status === 'fulfilled').length, 1);
  const id = results.find((x) => x.status === 'fulfilled').value.id;
  await t.test('last portion, status order and coupon limits', async () => {
    assert.equal(await stock(), 0);
    await query('update food_items set stock_count=2 where id=$1', [food]);
    await assert.rejects(place(), /Coupon/);
    await query('update coupons set usage_limit=2,valid_until=now() where code=$1', [promo]);
    await assert.rejects(place(), /Coupon/);
    await assert.rejects(kitchen(id, 'ready'), /invalid/);
    await kitchen(id, 'confirmed');
    await assert.rejects(change(id, customer, 'customer', 'cancelled'), /Cancellation/);
    await kitchen(id, 'preparing');
    await kitchen(id, 'ready');
    await assert.rejects(kitchen(id, 'delivered'), /invalid/);
    const claims = await Promise.all([
      pool.query('select * from claim_notices()'),
      pool.query('select * from claim_notices()'),
    ]);
    const notices = claims
      .flatMap((c) => c.rows)
      .filter((n) => [a, customer].includes(n.recipient) && n.status === 'ready');
    assert.deepEqual(notices.map((n) => n.audience).sort(), ['customer', 'delivery_partner']);
    assert.equal((await pool.query('select * from claim_notices()')).rowCount, 0);
    await query('delete from push_devices where user_id in ($1,$2)', [customer, a]);
  });
  await t.test('one courier claims, verifies and earns exactly once', async () => {
    const courier = (user, status, code) => change(id, user, 'delivery_partner', status, code);
    const claims = await Promise.allSettled(
      [a, b].map((user) => courier(user, 'out_for_delivery')),
    );
    assert.equal(claims.filter((x) => x.status === 'fulfilled').length, 1);
    const [winner, other] = claims[0].status === 'fulfilled' ? [a, b] : [b, a];
    await assert.rejects(courier(other, 'delivered', '123456'), /unavailable/);
    await assert.rejects(courier(winner, 'delivered', '000000'), /code/);
    await courier(winner, 'delivered', '123456');
    await assert.rejects(courier(winner, 'delivered', '123456'), /closed/);
    assert.equal(
      (await query('select courier_fee from orders where id=$1', [id])).courier_fee,
      1500,
    );
    assert.equal(
      (await query('select count(*)::int as n from order_status_history where order_id=$1', [id]))
        .n,
      6,
    );
  });
  await t.test('counter pickup skips dispatch', async () => {
    const pickup = await place(uuid(), {
      delivery_address: { id: 'pickup' },
      special_instructions: '',
      couponCode: '',
      total_amount: 1050,
    });
    for (const stage of ['confirmed', 'preparing', 'ready', 'delivered'])
      await kitchen(pickup.id, stage);
    assert.equal(pickup.handover_code, null);
  });
});
