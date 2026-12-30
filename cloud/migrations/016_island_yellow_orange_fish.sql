-- Register only the eight new Indian Island species for gifts and commands.
insert into fr_private.gift_fish_names (name) values
  ('绯红笛鲷'), ('蓝齿猪齿鱼'), ('灰马鲛'), ('黑石首鱼'),
  ('玛拉巴石斑鱼'), ('大型女王鱼'), ('红皇帝笛鲷'), ('大梭鱼')
on conflict (name) do nothing;
