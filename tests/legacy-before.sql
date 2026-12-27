-- Apply after schema.sql only on the disposable CI database.
insert into restaurants (id, name, slug, address, cover_image)
values ('eeeeeeee-0000-0000-0000-000000000001','Upgrade fixture','upgrade-fixture','Test','');
insert into profiles (id,email,full_name)
values ('eeeeeeee-0000-0000-0000-000000000002','fixture@example.invalid','Test customer');
insert into food_items (id, restaurant_id, name, slug, price, image_url)
values ('eeeeeeee-0000-0000-0000-000000000003','eeeeeeee-0000-0000-0000-000000000001','Dish','dish',100,'');
-- A replenishment followed by a sale. Neither min nor max is the correct count.
insert into food_customizations(food_item_id,name,options,created_at)
select 'eeeeeeee-0000-0000-0000-000000000003','__stock__',
       jsonb_build_array(jsonb_build_object('stock_count',qty)),now()-age_days*interval '1 day'
from (values (3,2),(1,7),(2,9)) as inventory(age_days,qty);
insert into orders (id, user_id, restaurant_id, order_number, delivery_address_snapshot,
                    status, subtotal_amount, total_amount, payment_method)
values ('eeeeeeee-0000-0000-0000-000000000004','eeeeeeee-0000-0000-0000-000000000002',
        'eeeeeeee-0000-0000-0000-000000000001','legacy-ticket','{}','placed',100,100,'cod');
insert into order_items (order_id,food_item_id,food_name,quantity,unit_price,total_price)
values ('eeeeeeee-0000-0000-0000-000000000004','eeeeeeee-0000-0000-0000-000000000003','Dish',1,100,100);
