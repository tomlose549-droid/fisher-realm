-- Allow the new species in gifts and remote fishing commands.
insert into fr_private.gift_fish_names (name) values ('短鳍蝙蝠鱼')
on conflict (name) do nothing;
