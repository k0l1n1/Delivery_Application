begin;
-- Existing outlets opt in after reviewing their stored hours.
alter table public.restaurants add column if not exists enforce_hours boolean not null default false;
alter table public.orders add column if not exists cancellation_reason text;
update public.orders set handover_code=(100000 + (('x'||substr(gen_random_uuid()::text,1,7))::bit(28)::int % 900000))::text
where not pickup and status not in ('delivered','cancelled') and handover_code is null;

create or replace function public.check_order_hours() returns trigger
language plpgsql set search_path=public,pg_temp as $$
declare
  r restaurants;
  local_time time := (now() at time zone 'Asia/Kolkata')::time;
begin
  select * into strict r from restaurants where id=new.restaurant_id for share;
  if r.enforce_hours and (case
    when r.opening_time is null or r.closing_time is null then true
    when r.opening_time < r.closing_time then local_time<r.opening_time or local_time>=r.closing_time
    when r.opening_time > r.closing_time then local_time<r.opening_time and local_time>=r.closing_time
    else false end)
  then raise exception 'Outlet closed. Check its opening hours (IST).'; end if;
  new.estimated_delivery_time:=now()+make_interval(mins=>greatest(1,coalesce(
    case when new.pickup then r.delivery_time_min else r.delivery_time_max end,25)));
  return new;
end $$;
drop trigger if exists order_hours on public.orders;
create trigger order_hours before insert on public.orders for each row execute function public.check_order_hours();

create or replace function public.record_cancellation() returns trigger
language plpgsql set search_path=public,pg_temp as $$
begin
  update orders set cancellation_reason=new.reason where id=new.order_id;
  return new;
end $$;
drop trigger if exists cancellation_reason on public.order_status_history;
create trigger cancellation_reason after insert on public.order_status_history
for each row when (new.status='cancelled') execute function public.record_cancellation();

-- Replace the cart and its lines as one write, preserving the old cart on failure.
create or replace function public.replace_cart(p_user uuid,p_restaurant uuid,p_lines jsonb)
returns uuid language plpgsql set search_path=public,pg_temp as $$
declare
  result uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_user::text,1));
  if p_lines='[]'::jsonb then delete from carts where user_id=p_user; return null; end if;
  if exists(select 1 from jsonb_array_elements(p_lines) line where not exists (
    select 1 from food_items f where f.id=(line->>'food_item_id')::uuid and f.restaurant_id=p_restaurant))
    then raise exception 'Invalid outlet or item.'; end if;
  select id into result from carts where user_id=p_user order by updated_at desc limit 1 for update;
  if found then
    update carts set restaurant_id=p_restaurant,updated_at=clock_timestamp() where id=result;
    delete from cart_items where cart_id=result;
  else
    insert into carts(user_id,restaurant_id) values(p_user,p_restaurant) returning id into result;
  end if;
  insert into cart_items(cart_id,food_item_id,quantity,selected_customizations,item_price,total_price)
    select result,i.food_item_id,i.quantity,i.selected_customizations,i.item_price,i.total_price
    from jsonb_populate_recordset(null::cart_items,p_lines) i;
  return result;
end $$;
revoke execute on function public.replace_cart(uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.replace_cart(uuid,uuid,jsonb) to service_role;
commit;
