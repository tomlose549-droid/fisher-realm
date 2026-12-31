-- Register the four additional Bynoe Harbour fish for gifts and commands.
insert into fr_private.gift_fish_names (name) values
  ('银大眼鲳'), ('斑带射水鱼'), ('斑点金钱鱼'), ('绿斑河豚')
on conflict (name) do nothing;
