-- Account-level appearance. Neither grants nor selections write a save document.
begin;
create table fr_private.profile_cosmetics(
  account_id uuid primary key references fr_private.accounts(id) on delete cascade,
  owned text[] not null default '{}',
  avatar text,
  card text,
  check (owned <@ array['creator','special fisher'] and array_position(owned,null) is null),
  check (avatar is null or avatar=any(owned)),
  check (card is null or card=any(owned))
);
alter table fr_private.profile_cosmetics enable row level security;

create or replace function fr_private.social_person(a fr_private.accounts) returns jsonb
language sql stable set search_path='' as $$
  select jsonb_build_object('id',a.id,'name',a.name,
    'online',coalesce(a.last_seen_at>now()-interval '60 seconds',false),
    'avatar',c.avatar,'card',c.card)
  from (values (a.id)) as person(id)
  left join fr_private.profile_cosmetics c on c.account_id=person.id
$$;

-- Only the signed-in owner's profile contains the unlock list.
create or replace function fr_private.social_profile(a fr_private.accounts) returns jsonb
language sql stable set search_path='' as $$
  select fr_private.social_person(a)||jsonb_build_object(
    'ownedStyles',coalesce((select c.owned from fr_private.profile_cosmetics c where c.account_id=a.id),'{}'::text[]),
    'nameVersion',a.name_version,
    'renameAvailableAt',case when a.name_changed_at is null then null else a.name_changed_at+interval '32 days' end)
$$;

create function fr_private.grant_profile_set(peer uuid,style text) returns jsonb
language plpgsql set search_path='' as $$
begin
  if style is null or style not in ('creator','special fisher') then raise exception 'INVALID_REQUEST';end if;
  if not exists(select 1 from fr_private.accounts a where a.id=peer and not a.disabled
      and (a.banned_until is null or a.banned_until<=now())
      and not exists(select 1 from fr_private.searcher_public_actor s where s.account_id=a.id))
    then raise exception 'PLAYER_UNAVAILABLE';end if;
  insert into fr_private.profile_cosmetics as c(account_id,owned) values(peer,array[style])
    on conflict(account_id) do update set owned=array_append(c.owned,style)
    where not (style=any(c.owned));
  return jsonb_build_object('ok',true,'granted',found,'style',style);
end $$;

create function fr_private.choose_profile_style(me uuid,p jsonb) returns jsonb
language plpgsql set search_path='' as $$
declare kind text:=p->>'kind'; style text:=p->>'style';
begin
  if kind is null or kind not in ('avatar','card') or not (p ? 'style')
    or (style is not null and style not in ('creator','special fisher'))
    then raise exception 'INVALID_REQUEST';end if;
  update fr_private.profile_cosmetics c
    set avatar=case when kind='avatar' then style else c.avatar end,
        card=case when kind='card' then style else c.card end
    where account_id=me and (style is null or style=any(c.owned));
  if not found and style is not null then raise exception 'STYLE_NOT_OWNED';end if;
  return jsonb_build_object('ok',true);
end $$;

-- Extend only the authenticated social dispatch and the audited public Searcher
-- issue branch. Fail closed if either installed function no longer matches.
do $migration$
declare definition text; anchor text;
begin
  definition:=pg_get_functiondef('fr_private.social(jsonb)'::regprocedure);
  anchor:='elsif op=''contacts'' then';
  if strpos(definition,anchor)=0 then raise exception 'Unexpected social dispatch';end if;
  execute replace(definition,anchor,
    'elsif op=''choose_style'' then result:=fr_private.choose_profile_style(a.id,p); '||anchor);

  definition:=pg_get_functiondef('fr_private.public_searcher(jsonb)'::regprocedure);
  anchor:='else result:=fr_private.gift_rpc(';
  if strpos(definition,anchor)=0 then raise exception 'Unexpected Searcher dispatch';end if;
  execute replace(definition,anchor,$branch$
    elsif domain='issue' and p#>>'{payload,command}' in ('creator','special fisher') then
      result:=fr_private.grant_profile_set((p->>'peer')::uuid,p#>>'{payload,command}');
    $branch$||anchor);
end $migration$;

revoke all on fr_private.profile_cosmetics from public,anon,authenticated;
revoke all on function fr_private.choose_profile_style(uuid,jsonb),fr_private.grant_profile_set(uuid,text) from public,anon,authenticated;
commit;
