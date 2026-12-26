-- Add only these five species to the gift and command allowlist.
insert into fr_private.gift_fish_names (name) values
  ('蓝马鲅'), ('长尾鱵'), ('黄金笛鲷'), ('斜带石斑鱼'), ('黄金鲹')
on conflict (name) do nothing;
