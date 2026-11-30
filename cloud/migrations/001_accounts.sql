-- Run once in the Supabase SQL editor. No service key belongs in the game.
begin;
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
create schema if not exists fr_private;
revoke all on schema fr_private from public, anon, authenticated;

create table fr_private.devices (
  id uuid primary key, created_count integer not null default 0 check(created_count between 0 and 2),
  blocked boolean not null default false
);
create table fr_private.accounts (
  id uuid primary key default gen_random_uuid(), name text not null, name_key text not null unique,
  password_hash text not null, registered_device uuid not null references fr_private.devices(id),
  created_at timestamptz not null default now(), disabled boolean not null default false,
  banned_until timestamptz
);
create table fr_private.documents (
  account_id uuid primary key references fr_private.accounts(id), revision bigint not null default 0,
  data jsonb not null, writer uuid, writer_token bytea, lease_until timestamptz,
  epoch bigint not null default 0, last_request uuid, last_payload bytea
);
create table fr_private.sessions (
  token_hash bytea primary key, account_id uuid not null references fr_private.accounts(id),
  device_id uuid not null references fr_private.devices(id), expires_at timestamptz not null
);
create table fr_private.attempts (name_key text primary key, failures integer not null, until_at timestamptz not null);
create table fr_private.legacy_claims (
  source_id uuid primary key, content_hash bytea not null unique,
  account_id uuid not null references fr_private.accounts(id), claimed_at timestamptz not null default now()
);
-- Foreign-key lookups and expired-session cleanup must not scan all accounts/sessions.
create index accounts_registered_device_idx on fr_private.accounts(registered_device);
create index sessions_account_idx on fr_private.sessions(account_id);
create index sessions_device_idx on fr_private.sessions(device_id);
create index sessions_expires_idx on fr_private.sessions(expires_at);
create index legacy_claims_account_idx on fr_private.legacy_claims(account_id);
alter table fr_private.devices enable row level security;
alter table fr_private.accounts enable row level security;
alter table fr_private.documents enable row level security;
alter table fr_private.sessions enable row level security;
alter table fr_private.attempts enable row level security;
alter table fr_private.legacy_claims enable row level security;

create function fr_private.empty_save() returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object('version',1,'revision',0,'activeId','1','slots',jsonb_build_array(
    jsonb_build_object('id','1','createdAt',now(),'data',jsonb_build_object(
      'inventory',jsonb_build_object('version',1,'items','[]'::jsonb),
      'discoveries',jsonb_build_object('version',1,'fishIds','[]'::jsonb)))))
$$;
create function fr_private.valid_save(s jsonb) returns boolean language plpgsql immutable set search_path='' as $$
declare item jsonb; ids text[] := '{}';
begin
  if not coalesce(jsonb_typeof(s)='object' and s->'version'='1'::jsonb
     and jsonb_typeof(s->'revision')='number' and (s->>'revision') ~ '^[0-9]+$'
     and (s->>'revision')::numeric<=9007199254740991
     and jsonb_typeof(s->'slots')='array',false) then return false; end if;
  if octet_length(s::text)>1048576 or jsonb_array_length(s->'slots') not between 1 and 3 then return false; end if;
  for item in select value from jsonb_array_elements(s->'slots') loop
    if not coalesce(jsonb_typeof(item)='object' and item->>'id' in ('1','2','3')
       and not (item->>'id'=any(ids)) and jsonb_typeof(item->'data')='object'
       and item#>'{data,inventory,version}'='1'::jsonb and jsonb_typeof(item#>'{data,inventory,items}')='array'
       and item#>'{data,discoveries,version}'='1'::jsonb and jsonb_typeof(item#>'{data,discoveries,fishIds}')='array',false)
       then return false; end if;
    ids:=array_append(ids,item->>'id');
  end loop;
  return coalesce(s->>'activeId'=any(ids) and s->'version'='1'::jsonb and s ? 'revision',false);
exception when others then return false;
end $$;

-- Registration, password check, optional migration and session creation are one transaction.
create function fr_private.login(p jsonb) returns jsonb language plpgsql set search_path='' as $$
declare
  display text:=normalize(btrim(p->>'name'),NFC); key_name text:=lower(normalize(btrim(p->>'name'),NFKC));
  pass text:=p->>'password'; device uuid:=(p->>'device')::uuid;
  d fr_private.devices; a fr_private.accounts; doc fr_private.documents; attempts fr_private.attempts;
  legacy jsonb:=p->'legacy'; source uuid; fingerprint bytea; claim fr_private.legacy_claims;
  token text; is_new boolean:=false; imported boolean:=false;
begin
  if display is null or char_length(display) not between 1 and 10 or display ~ '[[:cntrl:]]'
     or jsonb_typeof(p->'password')<>'string' or pass !~ '^[0-9]{6,10}$' or device is null
     then raise exception 'INVALID_CREDENTIALS'; end if;
  insert into fr_private.devices(id) values(device) on conflict do nothing;
  select * into d from fr_private.devices where id=device for update;
  if d.blocked then raise exception 'BROWSER_BLOCKED'; end if;
  perform pg_advisory_xact_lock(hashtextextended(key_name,0));
  select * into attempts from fr_private.attempts where name_key=key_name;
  if attempts.until_at>now() and attempts.failures>=8 then return jsonb_build_object('ok',false,'error','RATE_LIMIT'); end if;
  select * into a from fr_private.accounts where name_key=key_name for update;
  if a.id is null then
    if d.created_count>=2 then raise exception 'DEVICE_QUOTA'; end if;
    insert into fr_private.accounts(name,name_key,password_hash,registered_device)
      values(display,key_name,extensions.crypt(pass,extensions.gen_salt('bf',12)),device) returning * into a;
    update fr_private.devices set created_count=created_count+1 where id=device;
    insert into fr_private.documents(account_id,data) values(a.id,fr_private.empty_save());
    is_new:=true;
  elsif extensions.crypt(pass,a.password_hash)<>a.password_hash then
    insert into fr_private.attempts(name_key,failures,until_at) values(key_name,1,now()+interval '15 minutes')
      on conflict(name_key) do update set failures=case when fr_private.attempts.until_at<=now() then 1 else fr_private.attempts.failures+1 end,
      until_at=case when fr_private.attempts.until_at<=now() then now()+interval '15 minutes' else fr_private.attempts.until_at end;
    return jsonb_build_object('ok',false,'error','WRONG_PASSWORD');
  end if;
  if a.disabled or a.banned_until>now() then raise exception 'ACCOUNT_BLOCKED'; end if;
  select * into doc from fr_private.documents where account_id=a.id for update;
  if legacy is not null and legacy<>'null'::jsonb then
    if not fr_private.valid_save(legacy) then raise exception 'INVALID_SAVE'; end if;
    source:=(p->>'source')::uuid;
    if source is null then raise exception 'INVALID_SAVE'; end if;
    -- Ignore cosmetic timestamps, active slot and client revision when recognizing an old save.
    select extensions.digest(jsonb_agg(jsonb_build_object('id',v->'id','data',v->'data') order by v->>'id')::text,'sha256')
      into fingerprint from jsonb_array_elements(legacy->'slots') v;
    select * into claim from fr_private.legacy_claims where source_id=source or content_hash=fingerprint limit 1;
    if claim.account_id is not null and claim.account_id<>a.id then raise exception 'LEGACY_ALREADY_BOUND'; end if;
    if claim.account_id=a.id then imported:=true; -- A retry must never replace newer account progress.
    else
      if doc.revision<>0 then raise exception 'ACCOUNT_NOT_EMPTY'; end if;
      insert into fr_private.legacy_claims(source_id,content_hash,account_id) values(source,fingerprint,a.id);
      update fr_private.documents set data=legacy,revision=1 where account_id=a.id;
      imported:=true;
    end if;
  end if;
  delete from fr_private.attempts where name_key=key_name;
  -- Expired rows carry no usable session and are bounded on each successful login.
  delete from fr_private.sessions where expires_at<=now();
  token:=encode(extensions.gen_random_bytes(32),'hex');
  insert into fr_private.sessions values(extensions.digest(token,'sha256'),a.id,device,now()+interval '7 days');
  return jsonb_build_object('ok',true,'token',token,'profile',jsonb_build_object('id',a.id,'name',a.name),
    'created',is_new,'imported',imported,'expiresAt',now()+interval '7 days');
end $$;

create function fr_private.sync(action text,p jsonb) returns jsonb language plpgsql set search_path='' as $$
declare
  v_token_hash bytea:=extensions.digest(p->>'token','sha256'); session fr_private.sessions;
  a fr_private.accounts; doc fr_private.documents; client uuid:=(p->>'client')::uuid;
  payload jsonb:=p->'data'; request uuid; fingerprint bytea; owns boolean;
begin
  select * into session from fr_private.sessions where token_hash=v_token_hash and expires_at>now();
  if session.account_id is null then raise exception 'SESSION_EXPIRED'; end if;
  select * into a from fr_private.accounts where id=session.account_id;
  if a.disabled or a.banned_until>now() or exists(select 1 from fr_private.devices where id=session.device_id and blocked)
     then raise exception 'ACCOUNT_BLOCKED'; end if;
  select * into doc from fr_private.documents where account_id=a.id for update;
  owns:=coalesce(doc.writer=client and doc.writer_token=v_token_hash,false);
  if action='logout' then
    delete from fr_private.sessions where token_hash=v_token_hash;
    if owns then update fr_private.documents set lease_until=null,writer=null,writer_token=null where account_id=a.id; end if;
    return jsonb_build_object('ok',true);
  end if;
  if client is null then raise exception 'INVALID_REQUEST'; end if;
  if action='state' then
    if owns or doc.lease_until is null or doc.lease_until<=now() or p->'takeover'='true'::jsonb then
      if not owns or doc.lease_until<=now() then doc.epoch:=doc.epoch+1; end if;
      update fr_private.documents set writer=client,writer_token=v_token_hash,epoch=doc.epoch,lease_until=now()+interval '90 seconds'
        where account_id=a.id returning * into doc;
      owns:=true;
    end if;
    return jsonb_build_object('ok',true,'profile',jsonb_build_object('id',a.id,'name',a.name),
      'revision',doc.revision,'epoch',doc.epoch,'writable',owns) ||
      case when p->'revision'=to_jsonb(doc.revision) then jsonb_build_object('unchanged',true)
      else jsonb_build_object('data',doc.data) end;
  end if;
  if action<>'save' then raise exception 'INVALID_REQUEST'; end if;
  if not owns or doc.lease_until<=now() or (p->>'epoch')::bigint<>doc.epoch then raise exception 'WRITER_CHANGED'; end if;
  if not fr_private.valid_save(payload) then raise exception 'INVALID_SAVE'; end if;
  request:=(p->>'request')::uuid;
  if request is null or p->>'revision' is null or p->>'epoch' is null then raise exception 'INVALID_REQUEST'; end if;
  fingerprint:=extensions.digest(payload::text,'sha256');
  if doc.last_request=request then
    if doc.last_payload<>fingerprint then raise exception 'INVALID_REQUEST'; end if;
  else
    if (p->>'revision')::bigint<>doc.revision then raise exception 'SAVE_CONFLICT'; end if;
    if doc.revision>=9007199254740991 then raise exception 'INVALID_SAVE'; end if;
    update fr_private.documents set data=payload,revision=revision+1,last_request=request,last_payload=fingerprint,
      lease_until=now()+interval '90 seconds' where account_id=a.id returning * into doc;
  end if;
  return jsonb_build_object('ok',true,'revision',doc.revision,'epoch',doc.epoch);
end $$;

-- The only exposed entry point. Authentication, limits, ownership and CAS are server-side.
create function public.fr_account(action text,p jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
  if action='auth' then return fr_private.login(p); end if;
  if action in ('state','save','logout') then return fr_private.sync(action,p); end if;
  return jsonb_build_object('ok',false,'error','INVALID_REQUEST');
exception
  when raise_exception then return jsonb_build_object('ok',false,'error',sqlerrm);
  when unique_violation then return jsonb_build_object('ok',false,'error','REGISTRATION_CONFLICT');
  when others then return jsonb_build_object('ok',false,'error','INVALID_REQUEST');
end $$;
revoke all on all tables in schema fr_private from public, anon, authenticated;
revoke all on all functions in schema fr_private from public, anon, authenticated;
revoke all on function public.fr_account(text,jsonb) from public;
grant execute on function public.fr_account(text,jsonb) to anon, authenticated;
commit;
