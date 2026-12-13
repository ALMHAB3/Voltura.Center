-- Security hardening after the security review.
--
-- 1. Cost prices were readable by anyone: products are publicly readable and carried
--    cost_price; customers could also read orders.cost_total and order_items.unit_cost
--    of their own orders. Costs move to admin-only tables.
-- 2. Reviewers could edit their review's product_id (reviewing a product they never bought)
--    and author_name (posing as someone else). Only rating and comment stay editable.
-- 3. place_order() accepted unbounded text and unlimited pending orders per phone number.

-- ───────────── 1. Costs in admin-only tables ─────────────
create table public.product_costs (
  product_id bigint primary key references public.products (id) on delete cascade,
  cost_price integer not null check (cost_price >= 0),
  updated_at timestamptz not null default now()
);

create table public.order_costs (
  order_id uuid primary key references public.orders (id) on delete cascade,
  cost_total integer not null default 0
);

create table public.order_item_costs (
  order_item_id bigint primary key references public.order_items (id) on delete cascade,
  unit_cost integer not null default 0
);

alter table public.product_costs enable row level security;
alter table public.order_costs enable row level security;
alter table public.order_item_costs enable row level security;

create policy "product_costs: admin" on public.product_costs
  for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "order_costs: admin read" on public.order_costs
  for select to authenticated
  using ((select public.is_admin()));
create policy "order_item_costs: admin read" on public.order_item_costs
  for select to authenticated
  using ((select public.is_admin()));

revoke all on public.product_costs, public.order_costs, public.order_item_costs from anon;

insert into public.product_costs (product_id, cost_price)
select id, cost_price from public.products where cost_price is not null;
insert into public.order_costs (order_id, cost_total)
select id, cost_total from public.orders;
insert into public.order_item_costs (order_item_id, unit_cost)
select id, unit_cost from public.order_items;

-- The order guard compares cost_total; replace it before the column goes.
create or replace function public.guard_order_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (new.total, new.subtotal, new.product_discount, new.coupon_discount, new.delivery_fee, new.user_id, new.order_number)
     is distinct from
     (old.total, old.subtotal, old.product_discount, old.coupon_discount, old.delivery_fee, old.user_id, old.order_number) then
    raise exception 'لا يمكن تعديل مبالغ الطلب بعد إنشائه';
  end if;
  return new;
end;
$$;

alter table public.products drop column cost_price;
alter table public.orders drop column cost_total;
alter table public.order_items drop column unit_cost;

-- ───────────── 2. Reviews: only rating and comment are editable ─────────────
revoke update on public.reviews from anon, authenticated;
grant update (rating, comment) on public.reviews to authenticated;

-- ───────────── 3. place_order with input limits and costs in the new tables ─────────────
create or replace function public.place_order(
  p_items jsonb,
  p_customer_name text,
  p_phone text,
  p_city_id bigint,
  p_address text,
  p_payment_method public.payment_method,
  p_notes text default null,
  p_coupon_code text default null
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_item record;
  v_product public.products;
  v_city public.cities;
  v_coupon public.coupons;
  v_order_id uuid;
  v_order_number text;
  v_subtotal integer := 0;
  v_sale_total integer := 0;
  v_cost_total integer := 0;
  v_coupon_discount integer := 0;
  v_total integer;
  v_count integer;
  v_phone_digits text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
begin
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'السلة فارغة';
  end if;
  if jsonb_array_length(p_items) > 50 then
    raise exception 'عدد المنتجات في الطلب كبير جداً';
  end if;
  if coalesce(trim(p_customer_name), '') = '' or coalesce(trim(p_phone), '') = '' or coalesce(trim(p_address), '') = '' then
    raise exception 'الرجاء إكمال بيانات التوصيل';
  end if;
  -- Same limits as the checkout form, enforced here because the function can be called directly.
  if char_length(p_customer_name) > 80 or char_length(p_address) > 300 or char_length(coalesce(p_notes, '')) > 500
     or char_length(coalesce(p_coupon_code, '')) > 40 or char_length(p_phone) > 20 or length(v_phone_digits) < 9 then
    raise exception 'بيانات الطلب غير صالحة';
  end if;
  -- Unconfirmed orders hold stock; cap them per phone number to limit stock-blocking abuse.
  if (select count(*) from public.orders
      where status = 'pending'
        and created_at > now() - interval '24 hours'
        and regexp_replace(phone, '\D', '', 'g') like '%' || right(v_phone_digits, 9)) >= 3 then
    raise exception 'لديك 3 طلبات بانتظار التأكيد. تواصل معنا على واتساب لتأكيدها قبل طلب جديد';
  end if;

  select * into v_city from public.cities where id = p_city_id and is_active;
  if not found then
    raise exception 'المدينة المختارة غير متاحة للتوصيل';
  end if;

  create temporary table if not exists pg_temp._order_lines (product_id bigint primary key, quantity integer) on commit drop;
  truncate pg_temp._order_lines;
  insert into pg_temp._order_lines (product_id, quantity)
  select (e ->> 'product_id')::bigint, sum((e ->> 'quantity')::integer)
  from jsonb_array_elements(p_items) e
  group by 1;

  if exists (select 1 from pg_temp._order_lines where quantity is null or quantity < 1 or quantity > 99) then
    raise exception 'كمية غير صالحة';
  end if;

  for v_item in select * from pg_temp._order_lines order by product_id loop
    select * into v_product from public.products where id = v_item.product_id for update;
    if not found or not v_product.is_active then
      raise exception 'أحد المنتجات لم يعد متوفراً';
    end if;
    if v_product.stock < v_item.quantity then
      raise exception 'الكمية المطلوبة من "%" غير متوفرة (المتوفر: %)', v_product.name, v_product.stock;
    end if;
    v_subtotal := v_subtotal + v_product.price * v_item.quantity;
    v_sale_total := v_sale_total + v_product.sale_price * v_item.quantity;
    v_cost_total := v_cost_total
      + coalesce((select cost_price from public.product_costs where product_id = v_product.id), 0) * v_item.quantity;
  end loop;

  if coalesce(trim(p_coupon_code), '') <> '' then
    select * into v_coupon from public.coupons where code = upper(trim(p_coupon_code)) for update;
    if not found or not v_coupon.is_active
       or (v_coupon.starts_at is not null and now() < v_coupon.starts_at)
       or (v_coupon.expires_at is not null and now() > v_coupon.expires_at)
       or (v_coupon.usage_limit is not null and v_coupon.used_count >= v_coupon.usage_limit)
       or v_sale_total < v_coupon.min_subtotal then
      raise exception 'كود الخصم غير صالح لهذا الطلب';
    end if;
    v_coupon_discount := public.coupon_discount_for(v_coupon, v_sale_total);
    update public.coupons set used_count = used_count + 1 where id = v_coupon.id;
  end if;

  v_total := v_sale_total - v_coupon_discount + v_city.delivery_fee;

  insert into public.orders (
    user_id, payment_method, customer_name, phone, city_id, city_name, address, notes,
    subtotal, product_discount, coupon_id, coupon_code, coupon_discount, delivery_fee, total
  ) values (
    v_user, p_payment_method, trim(p_customer_name), trim(p_phone), v_city.id, v_city.name, trim(p_address),
    nullif(trim(coalesce(p_notes, '')), ''),
    v_subtotal, v_subtotal - v_sale_total, v_coupon.id, v_coupon.code, v_coupon_discount, v_city.delivery_fee, v_total
  )
  returning id, order_number into v_order_id, v_order_number;

  insert into public.order_costs (order_id, cost_total) values (v_order_id, v_cost_total);

  with inserted as (
    insert into public.order_items (
      order_id, product_id, product_name, product_slug, image_path, unit_price, unit_sale_price, quantity, line_total
    )
    select v_order_id, p.id, p.name, p.slug,
           (select pi.path from public.product_images pi where pi.product_id = p.id order by pi.sort_order, pi.id limit 1),
           p.price, p.sale_price, l.quantity, p.sale_price * l.quantity
    from pg_temp._order_lines l
    join public.products p on p.id = l.product_id
    returning id, product_id
  )
  insert into public.order_item_costs (order_item_id, unit_cost)
  select i.id, coalesce(pc.cost_price, 0)
  from inserted i left join public.product_costs pc on pc.product_id = i.product_id;

  update public.products p
  set stock = p.stock - l.quantity,
      sold_count = p.sold_count + l.quantity
  from pg_temp._order_lines l
  where p.id = l.product_id;

  get diagnostics v_count = row_count;

  if v_user is not null then
    delete from public.cart_items ci
    using public.carts c
    where ci.cart_id = c.id and c.user_id = v_user;
  end if;

  return jsonb_build_object('id', v_order_id, 'order_number', v_order_number, 'total', v_total, 'items', v_count);
end;
$$;

-- ───────────── Report reads costs from the admin-only tables ─────────────
create or replace function public.admin_report(p_from date, p_to date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_result jsonb;
begin
  if not public.is_admin() then
    raise exception 'غير مصرح';
  end if;

  with o as (
    select ord.*, coalesce(oc.cost_total, 0) as cost_total
    from public.orders ord
    left join public.order_costs oc on oc.order_id = ord.id
    where ord.created_at >= p_from::timestamptz
      and ord.created_at < (p_to + 1)::timestamptz
      and ord.status <> 'cancelled'
  ),
  oi as (
    select i.*, coalesce(ic.unit_cost, 0) as unit_cost
    from public.order_items i
    join o on o.id = i.order_id
    left join public.order_item_costs ic on ic.order_item_id = i.id
  )
  select jsonb_build_object(
    'orders_count', (select count(*) from o),
    'cancelled_count', (select count(*) from public.orders
                        where status = 'cancelled' and created_at >= p_from::timestamptz and created_at < (p_to + 1)::timestamptz),
    'items_sold', (select coalesce(sum(quantity), 0) from oi),
    'gross_sales', (select coalesce(sum(subtotal), 0) from o),
    'product_discounts', (select coalesce(sum(product_discount), 0) from o),
    'coupon_discounts', (select coalesce(sum(coupon_discount), 0) from o),
    'net_sales', (select coalesce(sum(subtotal - product_discount - coupon_discount), 0) from o),
    'delivery_fees', (select coalesce(sum(delivery_fee), 0) from o),
    'cost', (select coalesce(sum(cost_total), 0) from o),
    'profit', (select coalesce(sum(subtotal - product_discount - coupon_discount - cost_total), 0) from o),
    'collected', (select coalesce(sum(total), 0) from o),
    'by_day', (
      select coalesce(jsonb_agg(d order by d ->> 'day'), '[]'::jsonb) from (
        select jsonb_build_object(
          'day', to_char(created_at at time zone 'Africa/Tripoli', 'YYYY-MM-DD'),
          'orders', count(*),
          'net_sales', sum(subtotal - product_discount - coupon_discount),
          'profit', sum(subtotal - product_discount - coupon_discount - cost_total)
        ) d
        from o group by to_char(created_at at time zone 'Africa/Tripoli', 'YYYY-MM-DD')
      ) x
    ),
    'by_payment', (
      select coalesce(jsonb_object_agg(payment_method, cnt), '{}'::jsonb)
      from (select payment_method, count(*) cnt from o group by payment_method) x
    ),
    'top_products', (
      select coalesce(jsonb_agg(t order by (t ->> 'quantity')::int desc), '[]'::jsonb) from (
        select jsonb_build_object(
          'name', product_name,
          'quantity', sum(quantity),
          'revenue', sum(line_total),
          'profit', sum(line_total - unit_cost * quantity),
          'discount', sum((unit_price - unit_sale_price) * quantity)
        ) t
        from oi
        group by product_name
        order by sum(quantity) desc
        limit 10
      ) x
    )
  ) into v_result;

  return v_result;
end;
$$;
