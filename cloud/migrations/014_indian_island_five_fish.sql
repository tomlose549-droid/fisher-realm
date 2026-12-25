-- Extend the gift and remote command list for the new island species.
insert into fr_private.gift_fish_names (name) values
  ('平头鲻'), ('沙鲈'), ('条纹笛鲷'), ('印度尼西亚笛鲷'), ('澳洲海滩鲑')
on conflict (name) do nothing;
