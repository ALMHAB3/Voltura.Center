-- Delivery: no separate fee at checkout ("calculated with the price"); delivery time depends on the region.
--   West: 1-2 days · East: 2-4 days · South: 3-5 days

alter table public.cities
  add column region text not null default 'west' check (region in ('west', 'east', 'south'));

update public.cities set region = 'east' where name in ('بنغازي', 'البيضاء', 'طبرق', 'درنة', 'أجدابيا', 'المرج', 'شحات', 'الكفرة');
update public.cities set region = 'south' where name in ('سبها', 'أوباري', 'مرزق', 'غات', 'براك', 'هون', 'ودان');

-- Delivery is no longer charged separately. The column stays so past orders keep their amounts.
update public.cities set delivery_fee = 0 where delivery_fee <> 0;
alter table public.cities alter column delivery_fee set default 0;
alter table public.cities drop column delivery_days;
