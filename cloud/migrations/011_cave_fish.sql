-- Extend the existing friend gift and remote command allowlist only.
insert into fr_private.gift_fish_names (name) values
  ('南方洞穴盲螯虾'),
  ('洞穴天使鱼'),
  ('梅加拉亚巨型洞穴鱼'),
  ('犀角金线鲃'),
  ('洞螈'),
  ('魔鬼洞鳉鱼')
on conflict (name) do nothing;
