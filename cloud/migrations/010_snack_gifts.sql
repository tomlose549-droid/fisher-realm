-- Only friend-to-friend transfers accept these two collectibles.
-- Leave the fish catalog shared by give and realm owner unchanged.
do $migration$
declare
  definition text := pg_get_functiondef('fr_private.gift_rpc(jsonb)'::regprocedure);
  old_check text := $old$if fish is null or not exists(select 1 from fr_private.gift_fish_names where name=fish->>'name') then raise exception 'GIFT_FISH_GONE';end if;$old$;
begin
  if array_length(string_to_array(definition,old_check),1) is distinct from 2 then
    raise exception 'Unexpected gift_rpc send validation';
  end if;
  execute replace(definition,old_check,$new$
  if fish is null or (
    coalesce(fish->>'name','') not in ('桶装乐事','袋装乐事')
    and not exists(select 1 from fr_private.gift_fish_names where name=fish->>'name')
  ) then raise exception 'GIFT_FISH_GONE';end if;$new$);
end
$migration$;
