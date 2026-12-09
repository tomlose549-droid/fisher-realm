-- Additive shared desktop/mobile gift inbox. Deploy only after release approval.
begin;
create table fr_private.gifts (
 id uuid primary key default extensions.gen_random_uuid(),
 sender uuid not null references fr_private.accounts(id),
 recipient uuid not null references fr_private.accounts(id),
 request uuid not null, kind text not null check(kind in ('fish','command')),
 payload jsonb not null, message_id bigint references fr_private.messages(seq),
 created_at timestamptz not null default now(), claimed_at timestamptz,
 unique(sender,request)
);
create index gifts_inbox_idx on fr_private.gifts(recipient,created_at,id) where claimed_at is null;
create index gifts_daily_idx on fr_private.gifts(sender,created_at) where kind='fish';
create index gifts_message_idx on fr_private.gifts(message_id);
alter table fr_private.gifts enable row level security;

create function fr_private.gift_rpc(p jsonb) returns jsonb language plpgsql set search_path='' as $$
declare s fr_private.sessions; a fr_private.accounts; d fr_private.documents;
 g fr_private.gifts; op text:=p->>'op'; peer uuid; req uuid; candidate jsonb;
 slot_index integer; box_index integer; item_index integer; fish jsonb; seq_id bigint;
 rows_json jsonb; result jsonb; payload jsonb:=p->'payload';
begin
 select * into s from fr_private.sessions where token_hash=extensions.digest(p->>'token','sha256') and expires_at>now();
 if s.account_id is null then raise exception 'SESSION_EXPIRED';end if;
 select * into a from fr_private.accounts where id=s.account_id for no key update;
 if a.disabled or a.banned_until>now() or exists(select 1 from fr_private.devices where id=s.device_id and blocked) then raise exception 'ACCOUNT_BLOCKED';end if;
 if op='list' then
  if p->>'peer' is not null then
   peer:=(p->>'peer')::uuid;
   if not fr_private.is_friend(a.id,peer) then raise exception 'FRIEND_REQUIRED';end if;
   select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at),'[]') into rows_json from
    (select id,sender,recipient,kind,fr_private.gifts.payload,message_id::text,created_at,claimed_at from fr_private.gifts
     where kind='fish' and sender in(a.id,peer) and recipient in(a.id,peer) and message_id=any(array(select jsonb_array_elements_text(coalesce(p->'messages','[]'))::bigint)) limit 50)t;
  else
   select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at),'[]') into rows_json from
    (select id,sender,recipient,kind,fr_private.gifts.payload,created_at,claimed_at from fr_private.gifts where recipient=a.id and kind='command' and claimed_at is null order by created_at,id limit 20)t;
  end if;
  return jsonb_build_object('ok',true,'gifts',rows_json,'pendingFish',(select count(*) from fr_private.gifts where recipient=a.id and kind='fish' and claimed_at is null));
 end if;
 req:=(p->>'request')::uuid;
 if op in ('send','issue') then
  if req is null then raise exception 'INVALID_REQUEST';end if;
  select * into g from fr_private.gifts where sender=a.id and request=req;
  if g.id is not null then select * into d from fr_private.documents where account_id=a.id;return jsonb_build_object('ok',true,'gift',to_jsonb(g),'duplicate',true,'data',d.data,'revision',d.revision,'epoch',d.epoch);end if;
  peer:=(p->>'peer')::uuid;
  if peer is null or not exists(select 1 from fr_private.accounts where id=peer and not disabled and (banned_until is null or banned_until<=now())) then raise exception 'PLAYER_UNAVAILABLE';end if;
  if op='issue' then
   -- Deliberately open to every valid signed-in player, per the owner permission model.
   if (select count(*) from fr_private.gifts where sender=a.id and kind='command' and created_at>now()-interval '1 minute')>=30 then raise exception 'SOCIAL_RATE_LIMIT';end if;
   if payload->>'command' not in ('give','rich','clear','owner hack','realm owner','weather','67电竞不成') or coalesce(payload->>'command','')='' or coalesce(payload->>'slot','') not in ('1','2','3') then raise exception 'INVALID_REQUEST';end if;
   if payload->>'command'='rich' and (coalesce(payload->>'amount','') !~ '^[0-9]+$' or (payload->>'amount')::numeric>9007199254740991) then raise exception 'INVALID_REQUEST';end if;
   if payload->>'command' in ('give','realm owner') and not exists(select 1 from fr_private.gift_fish_names where name=payload->>'fish') then raise exception 'INVALID_REQUEST';end if;
   if payload->>'command'='weather' and coalesce(payload->>'weather','') not in ('day','night','rain','dusk') then raise exception 'INVALID_REQUEST';end if;
   if payload->>'command'='owner hack' and not exists(select 1 from fr_private.gift_quest_ids where owner=payload->>'owner' and id=payload->>'quest') then raise exception 'INVALID_REQUEST';end if;
   insert into fr_private.gifts(sender,recipient,request,kind,payload) values(a.id,peer,req,'command',payload) returning * into g;
   return jsonb_build_object('ok',true,'gift',to_jsonb(g));
  end if;
  if not fr_private.is_friend(a.id,peer) then raise exception 'FRIEND_REQUIRED';end if;
  if (select count(*) from fr_private.gifts where sender=a.id and kind='fish' and created_at>=date_trunc('day',now() at time zone 'Asia/Shanghai') at time zone 'Asia/Shanghai')>=3 then raise exception 'GIFT_DAILY_LIMIT';end if;
 end if;
 select * into d from fr_private.documents where account_id=a.id for update;
 if d.writer is distinct from (p->>'client')::uuid or d.writer_token is distinct from s.token_hash or d.lease_until<=now() or d.epoch is distinct from (p->>'epoch')::bigint then raise exception 'WRITER_CHANGED';end if;
 if op='claim' then
  select * into g from fr_private.gifts where id=(p->>'gift')::uuid and recipient=a.id for update;
  if g.id is null then raise exception 'GIFT_NOT_FOUND';end if;
  if g.claimed_at is not null then return jsonb_build_object('ok',true,'gift',to_jsonb(g),'data',d.data,'revision',d.revision,'epoch',d.epoch);end if;
 end if;
 if d.revision is distinct from (p->>'revision')::bigint then raise exception 'SAVE_CONFLICT';end if;
 if op='send' then
  select ordinality::int-1 into slot_index from jsonb_array_elements(d.data->'slots') with ordinality where value->>'id'=p->>'slot';
  box_index:=(p->>'box')::int;
  if slot_index is null or box_index is null or box_index not between 0 and 9 or coalesce(d.data#>>array['slots',slot_index::text,'data','inventory','storage','boxes',box_index::text,'unlocked'],'false')<>'true' then raise exception 'INVALID_REQUEST';end if;
  select value,ordinality::int-1 into fish,item_index from jsonb_array_elements(d.data#>array['slots',slot_index::text,'data','inventory','storage','boxes',box_index::text,'items']) with ordinality where value->>'id'=p->>'item';
  if fish is null or not exists(select 1 from fr_private.gift_fish_names where name=fish->>'name') then raise exception 'GIFT_FISH_GONE';end if;
  candidate:=d.data #- array['slots',slot_index::text,'data','inventory','storage','boxes',box_index::text,'items',item_index::text];
  -- Message insertion uses the same pair advisory lock as ordinary chat, preserving cursor order.
  perform lo from fr_private.friendships where lo=least(a.id,peer) and hi=greatest(a.id,peer) for update;
  insert into fr_private.messages(sender,recipient,request,body) values(a.id,peer,req,'🎁 '||(fish->>'name')) returning seq into seq_id;
  insert into fr_private.gifts(sender,recipient,request,kind,payload,message_id) values(a.id,peer,req,'fish',jsonb_build_object('fish',fish->>'name','sourceSlot',p->>'slot','sourceItem',fish),seq_id) returning * into g;
  candidate:=jsonb_set(candidate,'{revision}',to_jsonb((candidate->>'revision')::bigint+1));
  update fr_private.documents set data=candidate,revision=revision+1,last_request=null,last_payload=null where account_id=a.id returning * into d;
 elsif op='claim' then
  select * into g from fr_private.gifts where id=(p->>'gift')::uuid and recipient=a.id for update;
  if g.id is null then raise exception 'GIFT_NOT_FOUND';end if;
  if g.claimed_at is null then
   result:=fr_private.sync('save',p);
   update fr_private.gifts set claimed_at=now() where id=g.id returning * into g;
   select * into d from fr_private.documents where account_id=a.id;
  end if;
 else raise exception 'INVALID_REQUEST';end if;
 return jsonb_build_object('ok',true,'gift',to_jsonb(g),'data',d.data,'revision',d.revision,'epoch',d.epoch);
end $$;

create table fr_private.gift_fish_names(name text primary key);
create table fr_private.gift_quest_ids(owner text,id text,primary key(owner,id));
alter table fr_private.gift_fish_names enable row level security;
alter table fr_private.gift_quest_ids enable row level security;
insert into fr_private.gift_fish_names values ('罗非鱼'),('蓝鳃太阳鱼'),('红耳太阳鱼'),('黑莓鲈'),('金色闪光鲦'),('尼罗罗非鱼'),('普通鲤鱼'),('欧洲河鲈'),('白鮰'),('斑点叉尾鮰'),('大口黑鲈'),('链纹狗鱼'),('豹纹翼甲鲶'),('长吻雀鳝'),('玛雅慈鲷'),('地图鱼'),('佛罗里达雀鳝'),('黄鲶'),('弓鳍鱼'),('美洲鳗鲡'),('红鳍狗鱼'),('草鱼'),('行走鲶'),('杰克登普西慈鲷'),('孔雀鲈'),('非洲宝石慈鲷'),('湖吸口鱼'),('亚马逊长沙丁鱼'),('亚马逊银帕库鱼'),('条纹兔脂鲤'),('孔雀鱼'),('非洲胡子鲶'),('亚马逊布氏脂鲤'),('亚马逊淡水石首鱼'),('红腹食人鱼'),('南美狼鱼'),('布洛赫长须鲶'),('红腹帕库鱼'),('褐鳟'),('割喉鳟'),('坦巴基鱼'),('虎纹鸭嘴鲶'),('红尾鲶'),('亚马逊金鲶'),('黑龙鱼'),('银龙鱼'),('南方澳洲龙鱼'),('澳洲珍珠龙鱼'),('金龙鱼'),('亚洲龙鱼'),('斑鳢'),('乌鳢'),('小盾鳢'),('蓝宝石雷龙'),('眼镜蛇雷龙'),('七彩雷龙'),('黄金眼镜蛇雷龙'),('巴卡雷龙'),('粉红河豚'),('黑背巨鲶'),('低地电鳗'),('亚马逊巨鲶'),('巨骨舌鱼'),('墨西哥盲鱼'),('尤卡坦盲沼鳝'),('米切尔洞穴虾'),('莫氏洞穴虾'),('尤卡坦食蚊鱼');
insert into fr_private.gift_quest_ids values ('starter','main-1'),('starter','main-2'),('starter','main-3'),('starter','main-4'),('starter','main-5'),('starter','side-1'),('shop','shop-main-1'),('shop','shop-main-2'),('shop','shop-main-3'),('shop','shop-main-4'),('shop','shop-main-5'),('shop','shop-main-6'),('shop','shop-main-7'),('shop','shop-side1-1'),('shop','shop-side2-1'),('shop','shop-side2-2');
do $$ declare definition text;begin
 definition:=pg_get_functiondef('public.fr_account(text,jsonb)'::regprocedure);
 if strpos(definition,'if action=''directory''')=0 then raise exception 'Unexpected RPC definition';end if;
 definition:=replace(definition,'if action=''directory''','if action=''gifts'' then return fr_private.gift_rpc(p);end if; if action=''directory''');
 execute definition;
end $$;
revoke all on all tables in schema fr_private from public,anon,authenticated;
revoke all on all functions in schema fr_private from public,anon,authenticated;
commit;

