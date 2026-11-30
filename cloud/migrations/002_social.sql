-- Additive phase 2 migration. Keep game documents, leases and inventories untouched.
begin;
alter table fr_private.accounts add column name_changed_at timestamptz;
alter table fr_private.accounts add column name_version bigint not null default 0;
alter table fr_private.accounts add column last_seen_at timestamptz;
create index accounts_presence_idx on fr_private.accounts(last_seen_at desc) where not disabled;
create table fr_private.friend_requests (
  sender uuid not null references fr_private.accounts(id), recipient uuid not null references fr_private.accounts(id),
  created_at timestamptz not null default now(), primary key(sender,recipient), check(sender<>recipient)
);
create index friend_requests_recipient_idx on fr_private.friend_requests(recipient,created_at,sender);
create table fr_private.friendships (
  lo uuid not null references fr_private.accounts(id), hi uuid not null references fr_private.accounts(id),
  created_at timestamptz not null default now(), primary key(lo,hi), check(lo<hi)
);
create index friendships_hi_idx on fr_private.friendships(hi,lo);
create table fr_private.messages (
  seq bigint generated always as identity primary key,
  sender uuid not null references fr_private.accounts(id), recipient uuid not null references fr_private.accounts(id),
  request uuid not null, body text not null check(char_length(body) between 1 and 1000),
  created_at timestamptz not null default now(), unique(sender,request), check(sender<>recipient)
);
create index messages_pair_idx on fr_private.messages(least(sender,recipient),greatest(sender,recipient),seq desc);
create index messages_recipient_idx on fr_private.messages(recipient,sender,seq);
create index messages_sender_rate_idx on fr_private.messages(sender,created_at desc);
create table fr_private.message_reads (
  account_id uuid not null references fr_private.accounts(id), peer uuid not null references fr_private.accounts(id),
  seq bigint not null default 0, primary key(account_id,peer), check(account_id<>peer)
);
alter table fr_private.friend_requests enable row level security;
alter table fr_private.friendships enable row level security;
alter table fr_private.messages enable row level security;
alter table fr_private.message_reads enable row level security;

create function fr_private.is_friend(a uuid,b uuid) returns boolean language sql stable set search_path='' as $$
 select exists(select 1 from fr_private.friendships where lo=least(a,b) and hi=greatest(a,b))
$$;
create function fr_private.social_person(a fr_private.accounts) returns jsonb language sql stable set search_path='' as $$
 select jsonb_build_object('id',a.id,'name',a.name,'online',coalesce(a.last_seen_at>now()-interval '60 seconds',false),
   'avatar',null,'card',null)
$$;
create function fr_private.social_profile(a fr_private.accounts) returns jsonb language sql stable set search_path='' as $$
 select fr_private.social_person(a)||jsonb_build_object('nameVersion',a.name_version,
   'renameAvailableAt',case when a.name_changed_at is null then null else a.name_changed_at+interval '32 days' end)
$$;

create function fr_private.social_contacts(me uuid,p jsonb) returns jsonb language plpgsql set search_path='' as $$
declare people jsonb; incoming jsonb; total integer; query_name text:=lower(normalize(btrim(coalesce(p->>'query','')),NFKC));
  mode text:=coalesce(p->>'view','friends'); cursor_id uuid; cursor_name text; cursor_online boolean;
begin
 if mode not in ('friends','search') or char_length(query_name)>10 then raise exception 'INVALID_REQUEST'; end if;
 if p->'after' is not null and p->'after'<>'null'::jsonb then
   cursor_id:=(p#>>'{after,id}')::uuid;cursor_name:=p#>>'{after,name}';cursor_online:=(p#>>'{after,online}')::boolean;
   if cursor_id is null or cursor_name is null or cursor_online is null then raise exception 'INVALID_REQUEST'; end if;
 end if;
 select coalesce(jsonb_agg(person order by online desc,name_key,id),'[]'::jsonb) into people from (
   select a.id,a.name_key,coalesce(a.last_seen_at>now()-interval '60 seconds',false) online,
     fr_private.social_person(a)||jsonb_build_object('friend',fr_private.is_friend(me,a.id),
       'outgoing',exists(select 1 from fr_private.friend_requests where sender=me and recipient=a.id),
       'incoming',exists(select 1 from fr_private.friend_requests where sender=a.id and recipient=me),
       'unread',case when mode='friends' then (select count(*) from fr_private.messages m
         where m.sender=a.id and m.recipient=me and m.seq>coalesce((select r.seq from fr_private.message_reads r where r.account_id=me and r.peer=a.id),0)) else 0 end,
       'cursor',jsonb_build_object('id',a.id,'name',a.name_key,'online',coalesce(a.last_seen_at>now()-interval '60 seconds',false))) person
   from fr_private.accounts a where a.id<>me and not a.disabled and (a.banned_until is null or a.banned_until<=now())
     and case when mode='friends' then fr_private.is_friend(me,a.id)
       when query_name='' then a.last_seen_at>now()-interval '60 seconds'
       else strpos(a.name_key,query_name)>0 end
     and (cursor_id is null or
       ((not coalesce(a.last_seen_at>now()-interval '60 seconds',false)),a.name_key,a.id)>(not cursor_online,cursor_name,cursor_id))
   order by coalesce(a.last_seen_at>now()-interval '60 seconds',false) desc,a.name_key,a.id limit 51
 ) rows;
 select count(*)::int into total from fr_private.friend_requests where recipient=me;
 select coalesce(jsonb_agg(person order by created_at,id),'[]'::jsonb) into incoming from (
   select a.id,r.created_at,fr_private.social_person(a) person from fr_private.friend_requests r
   join fr_private.accounts a on a.id=r.sender where r.recipient=me and not a.disabled
     and (a.banned_until is null or a.banned_until<=now()) order by r.created_at,a.id limit 10
 ) rows;
 return jsonb_build_object('ok',true,'people',people-50,'hasMore',jsonb_array_length(people)>50,
   'requests',incoming,'requestCount',total);
end $$;

create function fr_private.social_request(me uuid,p jsonb) returns jsonb language plpgsql set search_path='' as $$
declare peer uuid:=(p->>'peer')::uuid; op text:=p->>'op'; pending boolean;
begin
 if peer is null or peer=me then raise exception 'INVALID_REQUEST'; end if;
 -- Lock both accounts in UUID order: inbox capacity and crossed requests serialize.
 perform id from fr_private.accounts where id in(me,peer) order by id for no key update;
 if not exists(select 1 from fr_private.accounts where id=peer and not disabled and (banned_until is null or banned_until<=now()))
   then raise exception 'PLAYER_UNAVAILABLE'; end if;
 if op='request' then
   if fr_private.is_friend(me,peer) then return jsonb_build_object('ok',true,'alreadyFriends',true); end if;
   if exists(select 1 from fr_private.friend_requests where sender=me and recipient=peer) then return jsonb_build_object('ok',true); end if;
   if exists(select 1 from fr_private.friend_requests where sender=peer and recipient=me) then raise exception 'REQUEST_INCOMING'; end if;
   if (select count(*) from fr_private.friend_requests where recipient=peer)>=10 then raise exception 'INBOX_FULL'; end if;
   if (select count(*) from fr_private.friend_requests where sender=me and created_at>now()-interval '1 minute')>=10 then raise exception 'SOCIAL_RATE_LIMIT'; end if;
   insert into fr_private.friend_requests(sender,recipient) values(me,peer);
 elsif op in ('accept','reject') then
   delete from fr_private.friend_requests where sender=peer and recipient=me returning true into pending;
   if op='accept' then
     if pending then insert into fr_private.friendships(lo,hi) values(least(me,peer),greatest(me,peer)) on conflict do nothing;
     elsif not fr_private.is_friend(me,peer) then raise exception 'REQUEST_GONE'; end if;
   end if;
 else raise exception 'INVALID_REQUEST'; end if;
 return jsonb_build_object('ok',true);
end $$;

create function fr_private.social_chat(me uuid,p jsonb) returns jsonb language plpgsql set search_path='' as $$
declare peer uuid:=(p->>'peer')::uuid; op text:=p->>'op'; text_body text; req uuid; existing fr_private.messages;
  rows_json jsonb; before_seq bigint:=(p->>'before')::bigint; after_seq bigint:=(p->>'after')::bigint; max_seq bigint; read_seq bigint;
begin
 if peer is null or peer=me or not fr_private.is_friend(me,peer) then raise exception 'FRIEND_REQUIRED'; end if;
 if not exists(select 1 from fr_private.accounts where id=peer and not disabled and (banned_until is null or banned_until<=now()))
   then raise exception 'PLAYER_UNAVAILABLE'; end if;
 if op='send' then
   text_body:=btrim(p->>'text');req:=(p->>'request')::uuid;
   if req is null or jsonb_typeof(p->'text')<>'string' or char_length(text_body) not between 1 and 1000
     or regexp_replace(text_body,E'[\n\r\t]','','g') ~ '[[:cntrl:]]' then raise exception 'INVALID_MESSAGE'; end if;
   perform id from fr_private.accounts where id=me for no key update;
   -- Serialize both senders in this conversation BEFORE assigning a message sequence.
   -- Otherwise a later committed sequence could hide an earlier uncommitted message from after-cursors.
   perform lo from fr_private.friendships where lo=least(me,peer) and hi=greatest(me,peer) for update;
   select * into existing from fr_private.messages where sender=me and request=req;
   if existing.seq is not null then
     if existing.recipient<>peer or existing.body<>text_body then raise exception 'INVALID_REQUEST'; end if;
   else
     if (select count(*) from fr_private.messages where sender=me and created_at>now()-interval '10 seconds')>=5 then raise exception 'SOCIAL_RATE_LIMIT'; end if;
     insert into fr_private.messages(sender,recipient,request,body) values(me,peer,req,text_body) returning * into existing;
   end if;
   return jsonb_build_object('ok',true,'message',jsonb_build_object('id',existing.seq::text,'sender',me,'text',existing.body,'createdAt',existing.created_at));
 end if;
 if op<>'history' or (before_seq is not null and after_seq is not null) or before_seq<0 or after_seq<0 then raise exception 'INVALID_REQUEST'; end if;
 select coalesce(max(seq),0) into max_seq from fr_private.messages where least(sender,recipient)=least(me,peer) and greatest(sender,recipient)=greatest(me,peer);
 -- Initial/older pages descend; incremental pages ascend so a long offline gap cannot skip messages.
 select coalesce(jsonb_agg(msg order by seq),'[]'::jsonb) into rows_json from (
   select seq,jsonb_build_object('id',seq::text,'sender',sender,'text',body,'createdAt',created_at) msg from fr_private.messages
   where least(sender,recipient)=least(me,peer) and greatest(sender,recipient)=greatest(me,peer)
     and seq<=max_seq and (before_seq is null or seq<before_seq) and (after_seq is null or seq>after_seq)
   order by case when after_seq is not null then seq end asc,seq desc limit 50
 ) history;
 read_seq:=case when after_seq is not null then coalesce((rows_json->-1->>'id')::bigint,after_seq) else max_seq end;
 if before_seq is null then
   insert into fr_private.message_reads(account_id,peer,seq) values(me,peer,read_seq)
     on conflict on constraint message_reads_pkey do update set seq=greatest(fr_private.message_reads.seq,excluded.seq);
 end if;
 return jsonb_build_object('ok',true,'messages',rows_json,'hasOlder',exists(select 1 from fr_private.messages
   where least(sender,recipient)=least(me,peer) and greatest(sender,recipient)=greatest(me,peer) and seq<coalesce((rows_json->0->>'id')::bigint,0)),
   'hasNewer',after_seq is not null and read_seq<max_seq);
end $$;

create function fr_private.social(p jsonb) returns jsonb language plpgsql set search_path='' as $$
declare s fr_private.sessions; a fr_private.accounts; op text:=p->>'op'; display text; new_key text; result jsonb;
begin
 select * into s from fr_private.sessions where token_hash=extensions.digest(p->>'token','sha256') and expires_at>now();
 if s.account_id is null then raise exception 'SESSION_EXPIRED'; end if;
 select * into a from fr_private.accounts where id=s.account_id;
 if a.disabled or a.banned_until>now() or exists(select 1 from fr_private.devices where id=s.device_id and blocked) then raise exception 'ACCOUNT_BLOCKED'; end if;
 if op='rename' then
   display:=normalize(btrim(p->>'name'),NFC);new_key:=lower(normalize(btrim(p->>'name'),NFKC));
   if display is null or char_length(display) not between 1 and 10 or display ~ '[[:cntrl:]]' then raise exception 'INVALID_NAME'; end if;
   perform pg_advisory_xact_lock(hashtextextended(new_key,0));
   select * into a from fr_private.accounts where id=s.account_id for update;
   if display<>a.name then
     if a.name_changed_at+interval '32 days'>now() then raise exception 'RENAME_COOLDOWN'; end if;
     if exists(select 1 from fr_private.accounts where name_key=new_key and id<>a.id) then raise exception 'NAME_TAKEN'; end if;
     update fr_private.accounts set name=display,name_key=new_key,name_changed_at=now(),name_version=name_version+1 where id=a.id returning * into a;
   end if;
   result:=jsonb_build_object('ok',true);
 elsif op='pulse' then
   result:=jsonb_build_object('ok',true,'requestCount',(select count(*) from fr_private.friend_requests where recipient=a.id));
 elsif op='contacts' then result:=fr_private.social_contacts(a.id,p);
 elsif op in ('request','accept','reject') then result:=fr_private.social_request(a.id,p);
 elsif op in ('send','history') then result:=fr_private.social_chat(a.id,p);
 else raise exception 'INVALID_REQUEST'; end if;
 update fr_private.accounts set last_seen_at=now() where id=a.id and (last_seen_at is null or last_seen_at<now()-interval '15 seconds');
 return result||jsonb_build_object('profile',fr_private.social_profile(a),'serverTime',now());
end $$;

-- Preserve the original RPC and all phase 1 behavior; add only the guarded social dispatcher.
create or replace function public.fr_account(action text,p jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
 if action='auth' then return fr_private.login(p); end if;
 if action in ('state','save','logout') then return fr_private.sync(action,p); end if;
 if action='social' then return fr_private.social(p); end if;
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
