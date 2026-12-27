import pg from 'pg';
import { randomUUID as uuid } from 'node:crypto';
import assert from 'node:assert/strict';
const url = process.env.TEST_DATABASE_URL;
assert.ok(
  url && ['localhost', '127.0.0.1'].includes(new URL(url).hostname),
  'Only use disposable local PostgreSQL',
);
const pool = new pg.Pool({ connectionString: url, max: 24 });
const times = [];
async function query(sql, args = []) {
  const start = performance.now();
  const result = await pool.query(sql, args);
  times.push(performance.now() - start);
  return result.rows[0];
}
const rest = uuid(),
  food = uuid(),
  staff = uuid(),
  count = 200;
try {
  await query(
    "insert into restaurants(id,name,slug,cover_image,address,minimum_order,delivery_fee) values($1,'Test',$2,'','',0,0)",
    [rest, rest],
  );
  await query(
    "insert into food_items(id,restaurant_id,name,slug,image_url,price,stock_count) values($1,$2,'Rice','rice','',1000,$3)",
    [food, rest, count],
  );
  const runner = uuid(),
    users = Array.from({ length: 40 }, () => uuid());
  for (const [id, role] of [
    [staff, 'restaurant_owner'],
    [runner, 'delivery_partner'],
    ...users.map((id) => [id, 'customer']),
  ])
    await query("insert into profiles(id,email,role,full_name) values($1,$2,$3,'Load test')", [
      id,
      id + '@example.invalid',
      role,
    ]);
  await query('insert into restaurant_users(user_id,restaurant_id) values($1,$2)', [staff, rest]);
  await query('insert into delivery_partners(user_id) values($1)', [runner]);
  const order = {
    restaurant_id: rest,
    delivery_address: { building_name: 'Block A' },
    special_instructions: 'Desk',
    total_amount: 1050,
    items: [{ food_item_id: food, quantity: 1, selected_customizations: [] }],
  };
  times.length = 0;
  const start = performance.now();
  await Promise.all(
    users.map(async (user, index) => {
      for (let i = 0; i < 5; i++) {
        const key = uuid();
        const submit = () =>
          query("select * from place_order($1,$2,'test',$3,'123456')", [user, key, order]);
        const ticket = await submit();
        if (index % 5 === 0) assert.equal((await submit()).id, ticket.id);
        await query(
          'select status from orders where user_id=$1 order by created_at desc limit 10',
          [user],
        );
        const advance = (actor, role, status) =>
          query("select advance_order($1,$2,$3,$4,'123456',null)", [
            ticket.id,
            actor,
            role,
            status,
          ]);
        if (index % 10 === 0) {
          await advance(user, 'customer', 'cancelled');
          continue;
        }
        for (const status of ['confirmed', 'preparing', 'ready'])
          await advance(staff, 'restaurant_owner', status);
        for (const status of ['out_for_delivery', 'delivered'])
          await advance(runner, 'delivery_partner', status);
      }
    }),
  );
  const elapsed = performance.now() - start;
  times.sort((a, b) => a - b);
  console.log({
    customers: users.length,
    tickets: count,
    calls: times.length,
    seconds: elapsed / 1000,
    p95ms: times[Math.ceil(times.length * 0.95) - 1],
  });
  assert.equal(
    (await query('select stock_count from food_items where id=$1', [food])).stock_count,
    20,
  );
  assert.deepEqual(
    await query(
      "select count(*)::int as total,count(*) filter(where status='delivered')::int as delivered from orders where restaurant_id=$1",
      [rest],
    ),
    { total: 200, delivered: 180 },
  );
} finally {
  await pool.end();
}
