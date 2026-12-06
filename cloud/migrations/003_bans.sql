-- User-approved policy: every active signed-in player may ban and unban.
-- This is NOT an administrator credential or a grant of password/save access.
begin;
create table fr_private.bans (
 id uuid primary key default gen_random_uuid(), actor uuid not null references fr_private.accounts(id),
 target uuid not null references fr_private.accounts(id), kind text not null check(kind in ('temporary','permanent')),
 device uuid references fr_private.devices(id), created_at timestamptz not null default now(), until_at timestamptz,
 revoked_at timestamptz, revoked_by uuid references fr_private.accounts(id),
 check((kind='temporary' and until_at is not null and device is null) or (kind='permanent' and until_at is null and device is not null))
);
create table fr_private.ban_members (
 ban_id uuid not null references fr_private.bans(id), account_id uuid not null references fr_private.accounts(id),
 primary key(ban_id,account_id)
);
-- Preserve any pre-existing restriction; revoking our ban must not erase it.
create table fr_private.ban_account_base (
 account_id uuid primary key references fr_private.accounts(id), disabled boolean not null, banned_until timestamptz
);
create table fr_private.ban_device_base (
 device_id uuid primary key references fr_private.devices(id), blocked boolean not null
);
create table fr_private.ban_requests (
 actor uuid not null references fr_private.accounts(id), request uuid not null, payload bytea not null,
 result jsonb not null, created_at timestamptz not null default now(), primary key(actor,request)
);
create index ban_members_account_idx on fr_private.ban_members(account_id,ban_id);
create index bans_device_idx on fr_private.bans(device) where revoked_at is null;
create index ban_requests_time_idx on fr_private.ban_requests(actor,created_at);
alter table fr_private.bans enable row level security;
alter table fr_private.ban_members enable row level security;
alter table fr_private.ban_account_base enable row level security;
alter table fr_private.ban_device_base enable row level security;
alter table fr_private.ban_requests enable row level security;

create function fr_private.ban_refresh(ids uuid[], p_device_id uuid) returns void language plpgsql set search_path='' as $$
begin
 update fr_private.accounts a set
 disabled=base.disabled or exists(select 1 from fr_private.ban_members m join fr_private.bans b on b.id=m.ban_id
   where m.account_id=a.id and b.kind='permanent' and b.revoked_at is null),
 banned_until=greatest(base.banned_until,(select max(b.until_at) from fr_private.ban_members m join fr_private.bans b on b.id=m.ban_id
   where m.account_id=a.id and b.kind='temporary' and b.revoked_at is null))
 from fr_private.ban_account_base base where a.id=base.account_id and a.id=any(ids);
 if p_device_id is not null then
  update fr_private.devices d set blocked=base.blocked or exists(select 1 from fr_private.bans b
   where b.device=d.id and b.kind='permanent' and b.revoked_at is null)
  from fr_private.ban_device_base base where base.device_id=d.id and d.id=p_device_id;
 end if;
end $$;

create function fr_private.moderation(p jsonb) returns jsonb language plpgsql set search_path='' as $$
declare
 s fr_private.sessions; a fr_private.accounts; target fr_private.accounts; event fr_private.bans;
 op text:=p->>'op'; query_name text; skip integer:=coalesce((p->>'offset')::integer,0);
 request_id uuid; fingerprint bytea; previous fr_private.ban_requests; result jsonb; rows jsonb;
 ids uuid[]; device_id uuid; expires timestamptz; duration integer; unit text; b_id uuid;
begin
 if op in ('ban','unban') then
  -- Serialize mutually opposing actions, then re-check the actor's current eligibility.
  perform pg_advisory_xact_lock(680067);
 end if;
 select * into s from fr_private.sessions where token_hash=extensions.digest(p->>'token','sha256') and expires_at>now();
 if s.account_id is null then raise exception 'SESSION_EXPIRED'; end if;
 select * into a from fr_private.accounts where id=s.account_id;
 if a.disabled or a.banned_until>now() or exists(select 1 from fr_private.devices where id=s.device_id and blocked)
  then raise exception 'ACCOUNT_BLOCKED'; end if;
 if skip not between 0 and 1000000 then raise exception 'INVALID_REQUEST'; end if;
 if op='list' then
  query_name:=lower(normalize(btrim(coalesce(p->>'query','')),NFKC));
  if char_length(query_name)>40 then raise exception 'INVALID_REQUEST'; end if;
  select coalesce(jsonb_agg(value order by id),'[]'::jsonb) into rows from (
   select id,jsonb_build_object('id',id,'name',name,'disabled',disabled,'bannedUntil',banned_until) value
   from fr_private.accounts where query_name='' or strpos(name_key,query_name)>0 order by id limit 26 offset skip
  ) q;
  return jsonb_build_object('ok',true,'people',case when jsonb_array_length(rows)>25 then rows-25 else rows end,
   'hasMore',jsonb_array_length(rows)>25,'serverTime',now());
 end if;
 if op='detail' then
  select * into target from fr_private.accounts where id=(p->>'target')::uuid;
  if target.id is null then raise exception 'PLAYER_UNAVAILABLE'; end if;
  select coalesce(jsonb_agg(value order by created_at desc,id desc),'[]'::jsonb) into rows from (
   select b.created_at,b.id,jsonb_build_object('id',b.id,'kind',b.kind,'createdAt',b.created_at,'untilAt',b.until_at,
    'revokedAt',b.revoked_at,'actor',actor.name,'revokedBy',revoker.name,
    'affected',(select count(*) from fr_private.ban_members where ban_id=b.id)) value
   from fr_private.ban_members m join fr_private.bans b on b.id=m.ban_id
   join fr_private.accounts actor on actor.id=b.actor left join fr_private.accounts revoker on revoker.id=b.revoked_by
   where m.account_id=target.id order by b.created_at desc,b.id desc limit 26 offset skip
  ) q;
  return jsonb_build_object('ok',true,'person',jsonb_build_object('id',target.id,'name',target.name,
    'disabled',target.disabled,'bannedUntil',target.banned_until),
   'bans',case when jsonb_array_length(rows)>25 then rows-25 else rows end,'hasMore',jsonb_array_length(rows)>25,'serverTime',now());
 end if;
 if op not in ('ban','unban') then raise exception 'INVALID_REQUEST'; end if;
 request_id:=(p->>'request')::uuid;
 if request_id is null then raise exception 'INVALID_REQUEST'; end if;
 fingerprint:=extensions.digest((p-'token'-'request')::text,'sha256');
 select * into previous from fr_private.ban_requests where actor=a.id and request=request_id;
 if previous.actor is not null then
  if previous.payload<>fingerprint then raise exception 'INVALID_REQUEST'; end if;
  return previous.result;
 end if;
 if (select count(*) from fr_private.ban_requests where actor=a.id and created_at>now()-interval '1 minute')>=30
  then raise exception 'MODERATION_RATE_LIMIT'; end if;
 if op='ban' then
  select * into target from fr_private.accounts where id=(p->>'target')::uuid;
  if target.id is null then raise exception 'PLAYER_UNAVAILABLE'; end if;
  -- Devices precede accounts, matching the registration/login lock order.
  device_id:=target.registered_device;
  perform 1 from fr_private.devices where id=device_id for update;
  if p->>'kind'='temporary' then
   if coalesce(p->>'duration','')!~'^[0-9]{1,7}$' then raise exception 'INVALID_BAN_DURATION'; end if;
   duration:=(p->>'duration')::integer;unit:=p->>'unit';
   if unit not in ('minutes','hours','days','years') or unit is null then raise exception 'INVALID_BAN_DURATION'; end if;
   expires:=now()+(duration::text||' '||unit)::interval;
   if expires<now()+interval '10 minutes' or expires>now()+interval '10 years' then raise exception 'INVALID_BAN_DURATION'; end if;
   ids:=array[target.id];device_id:=null;
  elsif p->>'kind'='permanent' then
   select array_agg(id order by id) into ids from fr_private.accounts where registered_device=device_id;
   insert into fr_private.ban_device_base select id,blocked from fr_private.devices where id=device_id on conflict do nothing;
  else raise exception 'INVALID_REQUEST'; end if;
  perform 1 from fr_private.accounts where id=any(ids) order by id for update;
  insert into fr_private.ban_account_base select id,disabled,banned_until from fr_private.accounts where id=any(ids) on conflict do nothing;
  insert into fr_private.bans(actor,target,kind,device,until_at) values(a.id,target.id,p->>'kind',device_id,expires) returning id into b_id;
  insert into fr_private.ban_members select b_id,unnest(ids);
 else
  select * into event from fr_private.bans where id=(p->>'ban')::uuid;
  if event.id is null then raise exception 'BAN_NOT_FOUND'; end if;
  device_id:=event.device;b_id:=event.id;
  select array_agg(account_id order by account_id) into ids from fr_private.ban_members where ban_id=b_id;
  if device_id is not null then perform 1 from fr_private.devices where id=device_id for update;end if;
  perform 1 from fr_private.accounts where id=any(ids) order by id for update;
  update fr_private.bans set revoked_at=now(),revoked_by=a.id where id=b_id and revoked_at is null;
 end if;
 perform fr_private.ban_refresh(ids,device_id);
 result:=jsonb_build_object('ok',true,'ban',b_id,'affected',cardinality(ids),'serverTime',now());
 insert into fr_private.ban_requests(actor,request,payload,result) values(a.id,request_id,fingerprint,result);
 return result;
end $$;

-- Separate website: authenticate existing accounts without registering or acquiring a save lease.
create function fr_private.searcher_login(p jsonb) returns jsonb language plpgsql set search_path='' as $$
declare
 display text:=normalize(btrim(p->>'name'),NFC); key_name text:=lower(normalize(btrim(p->>'name'),NFKC));
 pass text:=p->>'password'; device_id uuid:=(p->>'device')::uuid; a fr_private.accounts; d fr_private.devices;
 attempts fr_private.attempts; token text;
begin
 if display is null or char_length(display) not between 1 and 10 or display ~ '[[:cntrl:]]'
  or jsonb_typeof(p->'password') is distinct from 'string' or pass is null or pass !~ '^[0-9]{6,10}$' or device_id is null then raise exception 'INVALID_CREDENTIALS';end if;
 insert into fr_private.devices(id) values(device_id) on conflict do nothing;
 select * into d from fr_private.devices where id=device_id for update;
 if d.blocked then raise exception 'BROWSER_BLOCKED';end if;
 perform pg_advisory_xact_lock(hashtextextended(key_name,0));
 select * into attempts from fr_private.attempts where name_key=key_name;
 if attempts.until_at>now() and attempts.failures>=8 then return jsonb_build_object('ok',false,'error','RATE_LIMIT');end if;
 select * into a from fr_private.accounts where name_key=key_name for update;
 if a.id is null then raise exception 'ACCOUNT_NOT_FOUND';end if;
 if extensions.crypt(pass,a.password_hash)<>a.password_hash then
  insert into fr_private.attempts(name_key,failures,until_at) values(key_name,1,now()+interval '15 minutes')
   on conflict(name_key) do update set failures=case when fr_private.attempts.until_at<=now() then 1 else fr_private.attempts.failures+1 end,
   until_at=case when fr_private.attempts.until_at<=now() then now()+interval '15 minutes' else fr_private.attempts.until_at end;
  return jsonb_build_object('ok',false,'error','WRONG_PASSWORD');
 end if;
 if a.disabled or a.banned_until>now() then raise exception 'ACCOUNT_BLOCKED';end if;
 delete from fr_private.attempts where name_key=key_name;
 delete from fr_private.sessions where expires_at<=now();
 token:=encode(extensions.gen_random_bytes(32),'hex');
 insert into fr_private.sessions values(extensions.digest(token,'sha256'),a.id,device_id,now()+interval '7 days');
 return jsonb_build_object('ok',true,'token',token,'profile',jsonb_build_object('id',a.id,'name',a.name),'expiresAt',now()+interval '7 days');
end $$;

create or replace function public.fr_account(action text,p jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
 -- SQL NULL must not skip the password check in either login path.
 if action in ('auth','searcher_auth') and (jsonb_typeof(p->'password') is distinct from 'string'
  or coalesce(p->>'password','') !~ '^[0-9]{6,10}$') then
  return jsonb_build_object('ok',false,'error','INVALID_CREDENTIALS');
 end if;
 if action='auth' then return fr_private.login(p); end if;
 if action in ('state','save','logout') then return fr_private.sync(action,p); end if;
 if action='social' then return fr_private.social(p); end if;
 if action='moderation' then return fr_private.moderation(p); end if;
 if action='searcher_auth' then return fr_private.searcher_login(p);end if;
 if action='searcher_logout' then
  delete from fr_private.sessions where token_hash=extensions.digest(p->>'token','sha256');
  return jsonb_build_object('ok',true);
 end if;
 return jsonb_build_object('ok',false,'error','INVALID_REQUEST');
exception
 when raise_exception then return jsonb_build_object('ok',false,'error',sqlerrm);
 when unique_violation then return jsonb_build_object('ok',false,'error',case when action='social' then 'NAME_TAKEN' else 'REGISTRATION_CONFLICT' end);
 when others then return jsonb_build_object('ok',false,'error','INVALID_REQUEST');
end $$;
revoke all on all tables in schema fr_private from public,anon,authenticated;
revoke all on all sequences in schema fr_private from public,anon,authenticated;
revoke all on all functions in schema fr_private from public,anon,authenticated;
commit;
