begin;
-- Only server routes may write orders or change staff roles.
drop policy if exists "Users create orders" on public.orders;
drop policy if exists "Users update own profile" on public.profiles;
revoke insert,update,delete on public.orders,public.order_items,public.profiles from anon,authenticated;

alter table public.food_items add column if not exists stock_count integer;
alter table public.food_items drop constraint if exists stock_nonnegative;
alter table public.food_items add constraint stock_nonnegative check (stock_count >= 0);
update public.food_items f set stock_count=(c.options #>> '{0,stock_count}')::integer
from (
  select distinct on(food_item_id) food_item_id,options from public.food_customizations
  where name='__stock__' order by food_item_id,created_at desc,id desc
) c where c.food_item_id=f.id and f.stock_count is null;
-- Retain the legacy rows for rollback. New clients ignore them.
create table if not exists public.app_settings (
  id boolean primary key default true check (id), settings jsonb not null
);
alter table public.app_settings enable row level security;
insert into public.app_settings(settings)
select description::jsonb from public.food_categories where slug='__site_settings__' and description is not null
on conflict do nothing;

alter table public.orders
  add column if not exists request_id uuid,
  add column if not exists request_hash text,
  add column if not exists pickup boolean not null default false,
  add column if not exists handover_code text,
  add column if not exists coupon_id uuid references public.coupons on delete set null,
  add column if not exists courier_fee integer not null default 0;
alter table public.order_items add column if not exists reserved boolean not null default false;
update public.orders set pickup=true where delivery_address_snapshot->>'id'='pickup'
  or delivery_address_snapshot->>'label'='Restaurant Pickup'
  or delivery_address_snapshot->>'building_name'='Pick up from Restaurant';
create unique index if not exists order_request on public.orders(user_id,request_id);
create unique index if not exists courier_account on public.delivery_partners(user_id);
create index if not exists courier_queue on public.orders(delivery_partner_id,status,created_at desc);
create table if not exists public.order_status_history (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.orders on delete cascade,
  status text not null, actor text not null, reason text, created_at timestamptz not null default now()
);
alter table public.order_status_history enable row level security;
create index if not exists order_events on public.order_status_history(order_id,created_at);
grant all on public.app_settings,public.order_status_history to service_role;

-- The server validates the request shape. All prices and stock are read again under locks.
create or replace function public.place_order(
  p_user uuid, p_request uuid, p_hash text, p_order jsonb, p_code text
) returns public.orders language plpgsql set search_path=public,pg_temp as $$
declare
  result orders; outlet restaurants; dish food_items; promo coupons; grp food_customizations;
  line jsonb; opt jsonb; choices jsonb; verified jsonb; lines jsonb:='[]';
  settings jsonb; address jsonb:=p_order->'delivery_address';
  building text:=address->>'building_name';
  collect boolean:=address->>'id'='pickup';
  qty int; selected int; unit int; subtotal int:=0; fee int:=0; tax int; discount int:=0; total int;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_user::text||p_request::text,0));
  select * into result from orders where user_id=p_user and request_id=p_request;
  if found then
    if result.request_hash is distinct from p_hash then raise exception 'Checkout request changed. Please refresh.'; end if;
    return result;
  end if;
  select * into outlet from restaurants where id=(p_order->>'restaurant_id')::uuid for share;
  if outlet.is_active is not true then raise exception 'Outlet unavailable.'; end if;
  if coalesce(jsonb_array_length(p_order->'items'),0)=0 then raise exception 'Empty cart.'; end if;
  -- Consistent lock order across carts. Each repeated line sees the prior reservation.
  for line in select value from jsonb_array_elements(p_order->'items') order by (value->>'food_item_id')::uuid loop
    select * into dish from food_items where id=(line->>'food_item_id')::uuid and restaurant_id=outlet.id for update;
    qty:=(line->>'quantity')::int;
    if dish.is_available is not true or dish.price<0 or qty not between 1 and 50 or dish.stock_count<qty then
      raise exception 'Item unavailable or insufficient stock. Refresh your bag.';
    end if;
    unit:=dish.price;
    choices:=line->'selected_customizations';
    verified:='[]';
    for grp in select * from food_customizations where food_item_id=dish.id and name<>'__stock__' for share loop
      selected:=0;
      for opt in select candidate.value from jsonb_array_elements(grp.options) candidate where exists (
        select 1 from jsonb_array_elements(choices) c where c->>'group_name'=grp.name and c->>'option_id'=candidate.value->>'id'
      ) loop
        selected:=selected+1;
        unit:=unit+greatest(0,coalesce(opt->>'price_in_paise',opt->>'price','0')::int);
        verified:=verified||jsonb_build_object('group_name',grp.name,'option_id',opt->>'id','option_name',opt->>'name',
          'price_in_paise',greatest(0,coalesce(opt->>'price_in_paise',opt->>'price','0')::int));
      end loop;
      if selected<greatest(grp.min_selections,case when grp.is_required then 1 else 0 end)
        or selected>grp.max_selections or (grp.type='single' and selected>1) then raise exception 'Check required menu options.'; end if;
    end loop;
    if jsonb_array_length(verified)<>jsonb_array_length(choices) then raise exception 'Menu options changed.'; end if;
    subtotal:=subtotal+unit*qty;
    lines:=lines||jsonb_build_object('food_item_id',dish.id,'food_name',dish.name,'quantity',qty,
      'unit_price',unit,'total_price',unit*qty,'selected_customizations',verified,'reserved',dish.stock_count is not null);
    if dish.stock_count is not null then update food_items set stock_count=stock_count-qty where id=dish.id; end if;
  end loop;
  if subtotal<outlet.minimum_order then raise exception 'Minimum order not reached.'; end if;
  if collect is not true then
    collect:=false;
    if coalesce(trim(p_order->>'special_instructions'),'')='' or coalesce(trim(building),'')='' then
      raise exception 'Delivery location and instructions required.';
    end if;
    select a.settings into settings from app_settings a where id for share;
    if jsonb_array_length(settings->'deliveryLocations')>0 and not ((settings->'deliveryLocations') ? building)
      then raise exception 'Invalid delivery location.'; end if;
    fee:=greatest(0,coalesce((settings->'locationFees'->>building)::int,case when subtotal>=150000 then 0 else outlet.delivery_fee end));
  end if;
  if coalesce(p_order->>'couponCode','')<>'' then
    select * into promo from coupons where code=p_order->>'couponCode' for update;
    if promo.is_active is not true or promo.valid_from>now() or promo.valid_until<=now()
      or coalesce(promo.usage_count,0)>=promo.usage_limit or subtotal<promo.min_order_amount then
      raise exception 'Coupon expired, exhausted or ineligible.';
    end if;
    discount:=greatest(0,case when promo.discount_type='percentage'
      then least(round(subtotal::numeric*promo.discount_value/100)::int,promo.max_discount_amount)
      else promo.discount_value end);
    update coupons set usage_count=coalesce(usage_count,0)+1 where id=promo.id;
  end if;
  tax:=round(subtotal*0.05);
  total:=greatest(0,subtotal+tax+fee-discount);
  if total is distinct from (p_order->>'total_amount')::int then raise exception 'Prices changed. Refresh your bag before confirming.'; end if;
  insert into orders(order_number,user_id,restaurant_id,request_id,request_hash,pickup,delivery_address_snapshot,
    subtotal_amount,delivery_fee,tax_amount,discount_amount,total_amount,payment_method,special_instructions,coupon_id,handover_code)
  values('MC-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,16)),p_user,outlet.id,p_request,p_hash,collect,address,
    subtotal,fee,tax,discount,total,'cod',p_order->>'special_instructions',promo.id,case when not collect then p_code end)
  returning * into result;
  insert into order_items(order_id,food_item_id,food_name,quantity,unit_price,total_price,selected_customizations,reserved)
    select result.id,i.food_item_id,i.food_name,i.quantity,i.unit_price,i.total_price,i.selected_customizations,i.reserved
    from jsonb_populate_recordset(null::order_items,lines) i;
  insert into order_status_history(order_id,status,actor) values(result.id,'placed',p_user::text);
  return result;
end $$;

create or replace function public.advance_order(
  p_id uuid,p_actor text,p_role text,p_status text,p_code text,p_reason text
) returns void language plpgsql set search_path=public,pg_temp as $$
declare
  ticket orders; partner delivery_partners; item record;
begin
  select * into ticket from orders where id=p_id for update;
  if not found or ticket.status in ('cancelled','delivered') then raise exception 'Order unavailable or already closed.'; end if;
  if p_role='customer' then
    if ticket.user_id::text<>p_actor or ticket.status<>'placed' or p_status<>'cancelled' then raise exception 'Cancellation unavailable.'; end if;
  elsif p_role='restaurant_owner' then
    if not exists(select 1 from restaurant_users where user_id=p_actor::uuid and restaurant_id=ticket.restaurant_id)
      or ticket.status='out_for_delivery' then raise exception 'Not a kitchen action for this outlet.'; end if;
  elsif p_role='delivery_partner' then
    select * into partner from delivery_partners where user_id=p_actor::uuid for update;
    if not found or ticket.pickup then raise exception 'Delivery unavailable.'; end if;
    if p_status='out_for_delivery' and ticket.status='ready' and ticket.delivery_partner_id is null and partner.is_available then
      ticket.delivery_partner_id:=partner.id;
    elsif p_status='delivered' and ticket.status='out_for_delivery' and ticket.delivery_partner_id=partner.id then
      if ticket.handover_code is distinct from p_code then raise exception 'Check the customer handover code.'; end if;
      ticket.courier_fee:=1500;
      update delivery_partners set total_deliveries=coalesce(total_deliveries,0)+1 where id=partner.id;
    else raise exception 'Delivery unavailable. Refresh your queue.'; end if;
  elsif p_role is distinct from 'admin' then raise exception 'Unknown role.';
  end if;
  if p_status='cancelled' then
    if ticket.status='out_for_delivery' then raise exception 'Return the delivery to the kitchen before cancelling.'; end if;
    for item in select food_item_id,sum(quantity) as qty from order_items
      where order_id=p_id and reserved group by food_item_id order by food_item_id loop
      update food_items set stock_count=stock_count+item.qty where id=item.food_item_id;
    end loop;
    update coupons set usage_count=greatest(0,usage_count-1) where id=ticket.coupon_id;
  elsif p_status='ready' and ticket.status='out_for_delivery' and p_role='admin' then
    ticket.delivery_partner_id:=null;
  elsif not (
    (ticket.status='placed' and p_status='confirmed') or
    (ticket.status='confirmed' and p_status='preparing') or
    (ticket.status='preparing' and p_status='ready') or
    (ticket.status='ready' and ticket.pickup and p_status='delivered') or
    (p_role='delivery_partner' and p_status in ('out_for_delivery','delivered'))
  ) then raise exception 'Order stage has changed or transition is invalid.'; end if;
  update orders set status=p_status,delivery_partner_id=ticket.delivery_partner_id,
    courier_fee=ticket.courier_fee,updated_at=now(),
    handover_code=case when p_status not in ('delivered','cancelled') then handover_code end,
    delivered_at=case when p_status='delivered' then now() end where id=p_id;
  insert into order_status_history(order_id,status,actor,reason) values(p_id,p_status,p_actor,p_reason);
end $$;

revoke execute on function public.place_order(uuid,uuid,text,jsonb,text),public.advance_order(uuid,text,text,text,text,text) from public,anon,authenticated;
grant execute on function public.place_order(uuid,uuid,text,jsonb,text),public.advance_order(uuid,text,text,text,text,text) to service_role;
commit;
