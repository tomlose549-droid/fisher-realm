-- Add the four harbour species for gifts and remote fish commands.
insert into fr_private.gift_fish_names (name) values
  ('黑棘鲷'), ('红树林笛鲷'), ('王马鲅'), ('金目鲈')
on conflict (name) do nothing;
