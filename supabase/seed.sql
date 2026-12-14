-- Voltura Center starting data: departments, delivery cities and home page banners.
-- Products, brands and coupons are added from the admin dashboard.
begin;

insert into public.categories (name, slug, icon, sort_order) values
  ('لابتوبات', 'laptops', 'laptop', 0),
  ('هواتف', 'phones', 'smartphone', 1),
  ('شاشات', 'monitors', 'monitor', 2),
  ('قطع الكمبيوتر', 'pc-parts', 'cpu', 3),
  ('سماعات', 'audio', 'headphones', 4),
  ('إكسسوارات', 'accessories', 'mouse', 5);
insert into public.categories (name, slug, icon, sort_order, parent_id) values
  ('معالجات', 'processors', 'cpu', 6, (select id from public.categories where slug = 'pc-parts')),
  ('كروت شاشة', 'graphics-cards', 'gpu', 7, (select id from public.categories where slug = 'pc-parts')),
  ('رامات وتخزين', 'memory-storage', 'memory', 8, (select id from public.categories where slug = 'pc-parts'));

insert into public.cities (name, region, sort_order) values
  ('مصراتة', 'west', 0),
  ('طرابلس', 'west', 1),
  ('بنغازي', 'east', 2),
  ('الزاوية', 'west', 3),
  ('زليتن', 'west', 4),
  ('الخمس', 'west', 5),
  ('سرت', 'west', 6),
  ('سبها', 'south', 7),
  ('البيضاء', 'east', 8),
  ('طبرق', 'east', 9),
  ('غريان', 'west', 10),
  ('صبراتة', 'west', 11),
  ('ترهونة', 'west', 12),
  ('بني وليد', 'west', 13),
  ('درنة', 'east', 14),
  ('أجدابيا', 'east', 15);

-- Home page banners (images in /public/banners). Edit or replace them from the admin dashboard.
insert into public.banners (title, subtitle, image_path, link_url, button_label, sort_order) values
  ('لابتوبات للعمل والدراسة والألعاب', 'أجهزة أصلية بضمان، وتوصيل لكل المدن الليبية', '/banners/laptops.webp', '/category/laptops', 'تسوّق اللابتوبات', 0),
  ('عروض فولتورا', 'خصومات لفترة محدودة على منتجات مختارة', '/banners/offers.webp', '/offers', 'شاهد العروض', 1),
  ('أحدث الهواتف الذكية', 'اختر جهازك وادفع كاش عند الاستلام أو بالتحويل', '/banners/phones.webp', '/category/phones', 'تسوّق الهواتف', 2),
  ('جهّز مكتب الألعاب', 'سماعات وكيبوردات وماوسات لتجربة لعب أفضل', '/banners/gaming.webp', '/category/accessories', 'تسوّق الإكسسوارات', 3),
  ('قطع الكمبيوتر', 'كروت شاشة، معالجات، رامات ووحدات تخزين', '/banners/parts.webp', '/category/pc-parts', 'تسوّق القطع', 4),
  ('نوصل لكل ليبيا', 'الغربية من يوم إلى يومين، الشرقية من يومين إلى 4 أيام، الجنوبية من 3 إلى 5 أيام', '/banners/delivery.webp', '/shipping', 'الشحن والتوصيل', 5);

commit;
