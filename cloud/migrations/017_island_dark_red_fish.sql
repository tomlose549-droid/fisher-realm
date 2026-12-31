-- Extend the gift and command allowlist for the two Indian Island species.
insert into fr_private.gift_fish_names (name) values
  ('颊斑珊瑚鳟'), ('昆士兰巨石斑鱼')
on conflict (name) do nothing;
