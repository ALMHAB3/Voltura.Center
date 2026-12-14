-- Prices in US dollars; dinar prices come from an exchange rate the admin sets.
--
-- Admins enter price_usd (and cost_usd). The dinar price customers pay is
--   price     = ceil5(price_usd × rate)              (32 → 35, 37 → 40)
--   sale_price = ceil5(price × (100 − discount) / 100) (unchanged rule, public.discounted_price)
-- Changing the rate recalculates every product's dinar price.

create table public.store_settings (
  id smallint primary key default 1 check (id = 1),
  usd_to_lyd numeric(10, 4) not null check (usd_to_lyd > 0),
  updated_at timestamptz not null default now()
);
-- Starting rate. The demo prices were set at 5 LYD per USD; change it from the admin settings page.
insert into public.store_settings (id, usd_to_lyd) values (1, 5);

alter table public.store_settings enable row level security;
create policy "store_settings: public read" on public.store_settings
  for select to anon, authenticated using (true);
create policy "store_settings: admin update" on public.store_settings
  for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
revoke insert, delete on public.store_settings from anon, authenticated;

-- Round UP to the next multiple of 5.
create or replace function public.ceil5(p_value numeric)
returns integer
language sql
immutable
parallel safe
set search_path = ''
as $$
  select (ceil(p_value / 5) * 5)::integer;
$$;

-- ───────────── Products ─────────────
alter table public.products add column price_usd numeric(10, 2) check (price_usd > 0);
update public.products set price_usd = round(price / 5.0, 2);
alter table public.products alter column price_usd set not null;
-- price is always derived from price_usd (set by the trigger below); the default only satisfies NOT NULL for inserts.
alter table public.products alter column price set default 0;

create or replace function public.set_product_lyd_price()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.price := public.ceil5(new.price_usd * (select usd_to_lyd from public.store_settings where id = 1));
  return new;
end;
$$;

create trigger products_lyd_price
  before insert or update on public.products
  for each row execute function public.set_product_lyd_price();

-- A new rate reprices every product.
create or replace function public.reprice_products()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- An explicit WHERE: Supabase blocks UPDATE without one on API requests (pg_safeupdate).
  update public.products set price_usd = price_usd where id is not null;
  return null;
end;
$$;

create trigger store_settings_reprice
  after update of usd_to_lyd on public.store_settings
  for each row
  when (old.usd_to_lyd is distinct from new.usd_to_lyd)
  execute function public.reprice_products();

revoke execute on function public.set_product_lyd_price() from public, anon, authenticated;
revoke execute on function public.reprice_products() from public, anon, authenticated;

-- ───────────── Costs in dollars too ─────────────
alter table public.product_costs add column cost_usd numeric(10, 2) check (cost_usd >= 0);
update public.product_costs set cost_usd = round(cost_price / 5.0, 2);
alter table public.product_costs alter column cost_usd set not null;
alter table public.product_costs drop column cost_price;

-- ───────────── place_order: order costs converted at the current rate ─────────────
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
  v_rate numeric := (select usd_to_lyd from public.store_settings where id = 1);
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
      + round(coalesce((select cost_usd from public.product_costs where product_id = v_product.id), 0) * v_rate)::integer * v_item.quantity;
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
  select i.id, round(coalesce(pc.cost_usd, 0) * v_rate)::integer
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

-- ───────────── Each customer's display currency ─────────────
-- Orders are always recorded and paid in dinars; this only changes how prices are shown.
alter table public.profiles
  add column preferred_currency text not null default 'LYD' check (preferred_currency in ('LYD', 'USD'));
grant update (preferred_currency) on public.profiles to authenticated;
