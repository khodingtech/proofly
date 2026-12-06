-- Reference data for the MVP. User-generated content is created through the app.
-- Run after the migrations: supabase db seed (or paste into the SQL editor).

insert into public.shops (slug, name, affiliate) values
  ('takealot', 'Takealot', true),
  ('shein', 'SHEIN', false),
  ('temu', 'Temu', true),
  ('amazon', 'Amazon', true),
  ('other', 'Other shop', false)
on conflict (slug) do update set name = excluded.name, affiliate = excluded.affiliate;

insert into public.brands (slug, name, verified) values
  ('rooted-sa', 'Rooted SA', true),
  ('glow-lab', 'Glow Lab', true),
  ('dermapure', 'DermaPure', false),
  ('technest', 'TechNest', false),
  ('stride', 'Stride', false),
  ('movewell', 'MoveWell', false)
on conflict (slug) do update set name = excluded.name, verified = excluded.verified;

insert into public.products (slug, name, category, brand_id, shop_id, image_url)
values
  ('minoxidil-5-percent-hair-regrowth', 'Minoxidil 5% Hair Regrowth Solution', 'Hair & beard',
    (select id from public.brands where slug = 'rooted-sa'), (select id from public.shops where slug = 'takealot'),
    'https://images.unsplash.com/photo-1620916566398-39f1143ab7be?auto=format&fit=crop&w=800&q=70'),
  ('rosemary-mint-hair-growth-oil', 'Rosemary & Mint Hair Growth Oil', 'Hair & beard',
    (select id from public.brands where slug = 'glow-lab'), (select id from public.shops where slug = 'takealot'),
    'https://images.unsplash.com/photo-1608248543803-ba4f8c70ae0b?auto=format&fit=crop&w=800&q=70'),
  ('derma-roller-05mm', 'Derma Roller 0.5mm', 'Hair & beard',
    (select id from public.brands where slug = 'dermapure'), (select id from public.shops where slug = 'shein'),
    'https://images.unsplash.com/photo-1611930022073-b7a4ba5fcccd?auto=format&fit=crop&w=800&q=70'),
  ('beard-growth-kit', 'Beard Growth Kit', 'Hair & beard',
    (select id from public.brands where slug = 'rooted-sa'), (select id from public.shops where slug = 'takealot'),
    'https://images.unsplash.com/photo-1621607512214-68297480165e?auto=format&fit=crop&w=800&q=70'),
  ('wireless-earbuds-pro', 'Wireless Earbuds Pro', 'Tech',
    (select id from public.brands where slug = 'technest'), (select id from public.shops where slug = 'temu'),
    'https://images.unsplash.com/photo-1606220945770-b5b6c2c55bf1?auto=format&fit=crop&w=800&q=70'),
  ('20000mah-power-bank', '20,000mAh Power Bank', 'Tech',
    (select id from public.brands where slug = 'technest'), (select id from public.shops where slug = 'amazon'),
    'https://images.pexels.com/photos/11031423/pexels-photo-11031423.png?auto=compress&cs=tinysrgb&w=800'),
  ('linen-wide-leg-trousers', 'Linen Wide-Leg Trousers', 'Fashion',
    (select id from public.brands where slug = 'stride'), (select id from public.shops where slug = 'shein'),
    'https://images.unsplash.com/photo-1594633312681-425c7b97ccd1?auto=format&fit=crop&w=800&q=70'),
  ('chunky-platform-sneakers', 'Chunky Platform Sneakers', 'Fashion',
    (select id from public.brands where slug = 'stride'), (select id from public.shops where slug = 'temu'),
    'https://images.unsplash.com/photo-1549298916-b41d501d3772?auto=format&fit=crop&w=800&q=70'),
  ('vitamin-c-brightening-serum', 'Vitamin C Brightening Serum', 'Skin',
    (select id from public.brands where slug = 'glow-lab'), (select id from public.shops where slug = 'takealot'),
    'https://images.unsplash.com/photo-1620916297397-a4a5402a3c6c?auto=format&fit=crop&w=800&q=70'),
  ('led-face-mask', 'LED Face Mask', 'Skin',
    (select id from public.brands where slug = 'glow-lab'), (select id from public.shops where slug = 'shein'),
    'https://images.unsplash.com/photo-1570172619644-dfd03ed5d881?auto=format&fit=crop&w=800&q=70'),
  ('resistance-bands-set', 'Resistance Bands Set', 'Fitness',
    (select id from public.brands where slug = 'movewell'), (select id from public.shops where slug = 'temu'),
    'https://images.unsplash.com/photo-1598289431512-b97b0917affc?auto=format&fit=crop&w=800&q=70'),
  ('smart-fitness-watch', 'Smart Fitness Watch', 'Tech',
    (select id from public.brands where slug = 'technest'), (select id from public.shops where slug = 'temu'),
    'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=800&q=70')
on conflict (slug) do nothing;

insert into public.codes (shop_id, product_id, code, discount, expires_at, sponsored, notes)
values
  ((select id from public.shops where slug = 'shein'), null, 'SHEIN15', '15% off sitewide', '2027-03-31', false, 'Works on sale items too. Tested on two orders.'),
  ((select id from public.shops where slug = 'temu'), null, 'TEMU100', 'R100 off orders over R600', '2027-01-31', false, 'New accounts only, according to the terms.'),
  ((select id from public.shops where slug = 'takealot'), null, 'TAKE150', 'R150 off your first app order over R1,000', '2027-06-30', true, 'Sponsored placement. Terms apply.'),
  ((select id from public.shops where slug = 'takealot'), (select id from public.products where slug = 'vitamin-c-brightening-serum'), 'GLOW10', '10% off Glow Lab serums', '2027-02-28', true, 'Sponsored brand code.'),
  ((select id from public.shops where slug = 'amazon'), null, 'AMZ20', '20% off selected tech', '2026-12-31', false, 'Expires at the end of December.'),
  ((select id from public.shops where slug = 'takealot'), (select id from public.products where slug = 'minoxidil-5-percent-hair-regrowth'), 'ROOTED20', '20% off Rooted SA hair products', '2027-04-15', false, 'Works on the minoxidil and the beard kit.')
on conflict (shop_id, lower(code)) do nothing;

insert into public.ad_placements (page_type, slot, network, active) values
  ('review', 'after-body', 'adsense', true),
  ('product', 'sidebar', 'adsense', true),
  ('feed', 'inline-4', 'adsense', true)
on conflict (page_type, slot) do nothing;
