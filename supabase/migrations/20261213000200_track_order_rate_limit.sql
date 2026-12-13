-- Limit guessing on order tracking.
-- Order numbers are sequential (VC-1001, VC-1002…), so the phone number is the only secret.
-- After 5 wrong phone numbers for one order within an hour, tracking that order is refused
-- for the rest of the hour. track_order() is callable directly through the API, so the limit
-- lives here rather than in the website.

create table public.tracking_failures (
  id bigint generated always as identity primary key,
  order_number text not null,
  attempted_at timestamptz not null default now()
);
create index tracking_failures_lookup_idx on public.tracking_failures (order_number, attempted_at desc);

-- No policies: only the functions below (security definer) touch this table.
alter table public.tracking_failures enable row level security;
revoke all on public.tracking_failures from anon, authenticated;

-- Order details as shown to the customer. Internal: callers check access first.
create or replace function public.order_summary(p_order_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'order_number', o.order_number,
    'status', o.status,
    'payment_method', o.payment_method,
    'customer_name', o.customer_name,
    'city_name', o.city_name,
    'address', o.address,
    'subtotal', o.subtotal,
    'product_discount', o.product_discount,
    'coupon_discount', o.coupon_discount,
    'delivery_fee', o.delivery_fee,
    'total', o.total,
    'created_at', o.created_at,
    'items', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'name', oi.product_name, 'slug', oi.product_slug, 'image', oi.image_path,
        'quantity', oi.quantity, 'unit_sale_price', oi.unit_sale_price, 'line_total', oi.line_total
      ) order by oi.id), '[]'::jsonb)
      from public.order_items oi where oi.order_id = o.id
    )
  )
  from public.orders o
  where o.id = p_order_id;
$$;

revoke execute on function public.order_summary(uuid) from public, anon, authenticated;

-- Public tracking by order number + phone, with the attempt limit.
create or replace function public.track_order(p_order_number text, p_phone text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_number text := upper(trim(coalesce(p_order_number, '')));
  v_digits text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_order public.orders;
  v_failures integer;
begin
  if v_number = '' or length(v_number) > 20 or length(v_digits) < 9 or length(v_digits) > 15 then
    return null;
  end if;

  select * into v_order from public.orders where upper(order_number) = v_number;
  if not found then
    return null;
  end if;

  -- Old attempts are no longer needed.
  delete from public.tracking_failures
  where order_number = v_order.order_number and attempted_at < now() - interval '1 day';

  select count(*) into v_failures
  from public.tracking_failures
  where order_number = v_order.order_number and attempted_at > now() - interval '1 hour';

  if v_failures >= 5 then
    raise exception 'محاولات كثيرة لهذا الطلب. حاول بعد ساعة، أو تواصل معنا على واتساب';
  end if;

  if regexp_replace(v_order.phone, '\D', '', 'g') like '%' || right(v_digits, 9) then
    return public.order_summary(v_order.id);
  end if;

  insert into public.tracking_failures (order_number) values (v_order.order_number);
  return null;
end;
$$;

-- Confirmation page: the order id is a random UUID only the buyer receives. Not rate limited.
create or replace function public.get_order_by_id(p_order_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select public.order_summary(p_order_id);
$$;

-- Signed-in customers read their own order without the phone check (and without using up attempts).
create or replace function public.get_my_order(p_order_number text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select public.order_summary(o.id)
  from public.orders o
  where upper(o.order_number) = upper(trim(p_order_number))
    and o.user_id = (select auth.uid());
$$;

grant execute on function public.track_order(text, text) to anon, authenticated;
grant execute on function public.get_order_by_id(uuid) to anon, authenticated;
revoke execute on function public.get_my_order(text) from public, anon;
grant execute on function public.get_my_order(text) to authenticated;
