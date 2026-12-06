-- Public read-only name directory; moderation remains session-gated.
begin;
create function fr_private.searcher_directory(p jsonb) returns jsonb language plpgsql set search_path='' as $$
declare q text:=lower(normalize(btrim(coalesce(p->>'query','')),NFKC));
 skip integer:=coalesce((p->>'offset')::integer,0); people jsonb; total bigint;
begin
 if jsonb_typeof(p) is distinct from 'object' or char_length(q)>40 or skip not between 0 and 1000000 then raise exception 'INVALID_REQUEST';end if;
 select count(*) into total from fr_private.accounts where q='' or strpos(name_key,q)>0;
 select coalesce(jsonb_agg(person order by id),'[]'::jsonb) into people from (
  select id,jsonb_build_object('id',id,'name',name) person from fr_private.accounts
  where q='' or strpos(name_key,q)>0 order by id limit 51 offset skip
 ) rows;
 return jsonb_build_object('ok',true,'people',case when jsonb_array_length(people)>50 then people-50 else people end,
  'total',total,'hasMore',jsonb_array_length(people)>50,'serverTime',now());
end $$;
create or replace function public.fr_account(action text,p jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
 if action in ('auth','searcher_auth') and (jsonb_typeof(p->'password') is distinct from 'string'
  or coalesce(p->>'password','') !~ '^[0-9]{6,10}$') then
  return jsonb_build_object('ok',false,'error','INVALID_CREDENTIALS');
 end if;
 if action='directory' then return fr_private.searcher_directory(p);end if;
 if action='auth' then return fr_private.login(p);end if;
 if action in ('state','save','logout') then return fr_private.sync(action,p);end if;
 if action='social' then return fr_private.social(p);end if;
 if action='moderation' then return fr_private.moderation(p);end if;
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
revoke all on function fr_private.searcher_directory(jsonb) from public,anon,authenticated;
commit;
