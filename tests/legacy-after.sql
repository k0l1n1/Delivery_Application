do $$
declare
  dish constant uuid := 'eeeeeeee-0000-0000-0000-000000000003';
  ticket constant uuid := 'eeeeeeee-0000-0000-0000-000000000004';
begin
  if (select stock_count from food_items where id=dish) is distinct from 7
     or (select count(*) from food_customizations where food_item_id=dish and name='__stock__') <> 3
  then raise exception 'Migration must import newest stock and preserve all legacy entries'; end if;
  if not exists (select from orders where id=ticket and status='placed' and total_amount=100
                 and handover_code ~ '^[0-9]{6}$')
     or not exists (select from order_items where order_id=ticket and food_item_id=dish
                    and quantity=1 and not reserved)
  then raise exception 'Legacy delivery or its line item was not preserved'; end if;
  perform advance_order(ticket,'eeeeeeee-0000-0000-0000-000000000002','customer','cancelled',null,null);
  if (select stock_count from food_items where id=dish) is distinct from 7
  then raise exception 'Cancellation restored inventory that was never reserved'; end if;
end $$;
