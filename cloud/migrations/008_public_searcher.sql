-- Public searcher operations explicitly requested by the game owner.
begin;
create table fr_private.searcher_public_actor(singleton boolean primary key default true check(singleton),account_id uuid not null references fr_private.accounts(id),device_id uuid not null references fr_private.devices(id));
create table fr_private.searcher_public_audit(visitor uuid not null,request uuid not null,domain text not null,payload jsonb not null,result jsonb not null,created_at timestamptz not null default now(),primary key(visitor,request));
create index searcher_public_rate_idx on fr_private.searcher_public_audit(visitor,created_at desc);
alter table fr_private.searcher_public_actor enable row level security;
alter table fr_private.searcher_public_audit enable row level security;
create function fr_private.public_searcher(p jsonb) returns jsonb language plpgsql set search_path='' as $$
declare v_visitor uuid:=(p->>'visitor')::uuid; req uuid:=(p->>'request')::uuid;
 actor fr_private.searcher_public_actor; old fr_private.searcher_public_audit;
 domain text:=p->>'domain'; op text:=p->>'op'; token text; result jsonb; payload jsonb:=p-'token'-'visitor'-'request';
begin
 if v_visitor is null or domain not in ('moderation','issue') or domain is null then raise exception 'INVALID_REQUEST';end if;
 if domain='moderation' and coalesce(op,'') not in ('list','detail','ban','unban') then raise exception 'INVALID_REQUEST';end if;
 perform pg_advisory_xact_lock(hashtextextended('searcher-public-actor',0));
 select * into actor from fr_private.searcher_public_actor;
 if actor.account_id is null then
  actor.device_id:=extensions.gen_random_uuid();insert into fr_private.devices(id) values(actor.device_id);
  insert into fr_private.accounts(name,name_key,password_hash,registered_device) values('公开访客','__internal_public_searcher__',extensions.crypt(encode(extensions.gen_random_bytes(32),'hex'),extensions.gen_salt('bf',10)),actor.device_id) returning id into actor.account_id;
  insert into fr_private.searcher_public_actor values(true,actor.account_id,actor.device_id);
 end if;
 if p->>'target'=actor.account_id::text or p->>'peer'=actor.account_id::text then raise exception 'INVALID_REQUEST';end if;
 if domain='issue' or op in ('ban','unban') then
  if req is null then raise exception 'INVALID_REQUEST';end if;
  select * into old from fr_private.searcher_public_audit where searcher_public_audit.visitor=v_visitor and request=req;
  if old.request is not null then if old.payload<>payload then raise exception 'INVALID_REQUEST';end if;return old.result;end if;
  if (select count(*) from fr_private.searcher_public_audit a where a.visitor=v_visitor and a.created_at>now()-interval '1 minute')>=30 then raise exception 'MODERATION_RATE_LIMIT';end if;
 end if;
 -- An internal, request-scoped identity keeps existing audit foreign keys intact.
 -- No token/password is returned, no player account or game save is impersonated.
 token:=encode(extensions.gen_random_bytes(32),'hex');
 insert into fr_private.sessions values(extensions.digest(token,'sha256'),actor.account_id,actor.device_id,now()+interval '1 minute');
 if domain='moderation' then result:=fr_private.moderation((p-'visitor'-'domain')||jsonb_build_object('token',token,'request',case when req is null then null else md5(v_visitor::text||req::text)::uuid end));
 else result:=fr_private.gift_rpc((p-'visitor'-'domain')||jsonb_build_object('op','issue','token',token,'request',md5(v_visitor::text||req::text)::uuid));end if;
 delete from fr_private.sessions where token_hash=extensions.digest(token,'sha256');
 if domain='issue' or op in ('ban','unban') then insert into fr_private.searcher_public_audit(visitor,request,domain,payload,result) values(v_visitor,req,domain,payload,result);end if;
 return result;
end $$;
do $$ declare definition text;begin
 definition:=pg_get_functiondef('public.fr_account(text,jsonb)'::regprocedure);
 if strpos(definition,'if action=''directory''')=0 then raise exception 'Unexpected RPC definition';end if;
 execute replace(definition,'if action=''directory''','if action=''public_searcher'' then return fr_private.public_searcher(p);end if; if action=''directory''');
 definition:=pg_get_functiondef('fr_private.searcher_directory(jsonb)'::regprocedure);
 execute replace(definition,'where q='''' or strpos(name_key,q)>0','where name_key<>''__internal_public_searcher__'' and (q='''' or strpos(name_key,q)>0)');
 definition:=pg_get_functiondef('fr_private.moderation(jsonb)'::regprocedure);
 execute replace(definition,'if target.id is null then','if target.id is null or exists(select 1 from fr_private.searcher_public_actor where account_id=target.id) then');
end $$;
revoke all on all tables in schema fr_private from public,anon,authenticated;
revoke all on all functions in schema fr_private from public,anon,authenticated;
commit;
