begin;
create table if not exists public.push_devices (
 token text primary key, user_id uuid not null references public.profiles on delete cascade,
 platform text not null check(platform in ('android','web')),
 updated_at timestamptz not null default now()
);
create index if not exists push_users on public.push_devices(user_id);
create table if not exists public.push_queue (
 event_id bigint references public.order_status_history on delete cascade,
 token text references public.push_devices on delete cascade,
 recipient uuid not null references public.profiles on delete cascade,
 audience text not null, attempts int not null default 0,
 available_at timestamptz not null default now(),
 primary key(event_id,token)
);
alter table public.push_devices enable row level security;
alter table public.push_queue enable row level security;
revoke all on public.push_devices, public.push_queue from anon,authenticated;
grant all on public.push_devices, public.push_queue to service_role;
create index if not exists push_due on public.push_queue(available_at);

create or replace function public.enqueue_order_notice() returns trigger
language plpgsql set search_path=public,pg_temp as $$
begin
 insert into push_queue(event_id,token,recipient,audience)
 select new.id,d.token,d.user_id,p.role
 from orders o join push_devices d on true join profiles p on p.id=d.user_id
 where o.id=new.order_id and (
   (p.role='customer' and d.user_id=o.user_id and new.status<>'placed')
   or (p.role='restaurant_owner' and new.status in ('placed','cancelled') and exists(
     select 1 from restaurant_users r where r.restaurant_id=o.restaurant_id and r.user_id=d.user_id))
   or (p.role='delivery_partner' and new.status='ready' and not o.pickup and exists(
     select 1 from delivery_partners c where c.user_id=d.user_id and c.is_available))
 );
 return new;
end $$;
drop trigger if exists enqueue_order_notice on public.order_status_history;
create trigger enqueue_order_notice after insert on public.order_status_history
 for each row execute function public.enqueue_order_notice();

create or replace function public.claim_notices()
returns table(event_id bigint,token text,recipient uuid,audience text,status text,platform text)
language plpgsql set search_path=public,pg_temp as $$
begin
 delete from push_queue q using order_status_history h,orders o
 where q.event_id=h.id and o.id=h.order_id and
 (h.created_at<now()-interval '30 minutes' or o.status<>h.status or (q.attempts>=5 and q.available_at<=now()));
 return query
 with batch as (
 select q.event_id,q.token,h.status,d.platform from push_queue q
 join push_devices d on d.token=q.token and d.user_id=q.recipient
 join profiles p on p.id=q.recipient and p.role=q.audience
 join order_status_history h on h.id=q.event_id
 join orders o on o.id=h.order_id
 where q.available_at<=now() and q.attempts<5 and (
   (p.role='customer' and o.user_id=p.id)
   or (p.role='restaurant_owner' and exists(select 1 from restaurant_users r where r.restaurant_id=o.restaurant_id and r.user_id=p.id))
   or (p.role='delivery_partner' and exists(select 1 from delivery_partners c where c.user_id=p.id and c.is_available)))
 order by q.available_at limit 30 for update of q skip locked
 )
 update push_queue q set attempts=q.attempts+1,available_at=now()+interval '60 seconds'*(1+q.attempts)
 from batch b where q.event_id=b.event_id and q.token=b.token
 returning q.event_id,q.token,q.recipient,q.audience,b.status,b.platform;
end $$;
revoke execute on function public.claim_notices() from public,anon,authenticated;
grant execute on function public.claim_notices() to service_role;
commit;
