-- Register the four new Indian Island fish for gifts and commands.
insert into fr_private.gift_fish_names (name) values
  ('长尾金枪鱼'), ('海鲡'), ('西班牙马鲛'), ('巨鲹')
on conflict (name) do nothing;
