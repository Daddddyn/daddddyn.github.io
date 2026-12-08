-- Tempo on Supabase. Supabase -> SQL Editor -> New query -> paste -> Run.
-- Safe to re-run at any time: it keeps players, ratings and games and only adds or updates what changed.
-- Optional: Database -> Extensions -> enable pg_cron, then re-run this file so abandoned games are also
-- settled while nobody has the site open.

create table if not exists profiles(
  id uuid primary key references auth.users on delete cascade,
  name text not null,
  ratings jsonb not null default '{"bullet":{"r":1200,"n":0},"blitz":{"r":1200,"n":0},"rapid":{"r":1200,"n":0},"classical":{"r":1200,"n":0}}',
  w int not null default 0, l int not null default 0, d int not null default 0,
  created timestamptz not null default now());
create unique index if not exists profiles_name on profiles(lower(name));
create table if not exists games(
  id text primary key, v int not null default 0,
  w uuid, b uuid, wn text, bn text, pre jsonb not null default '{}', post jsonb,
  base int not null, inc int not null, rated boolean not null, cls text not null,
  status text not null default 'playing', res text, why text, deltas jsonb,
  ucis text[] not null default '{}', sans text[] not null default '{}', ms int[] not null default '{}',
  cw float not null, cb float not null, turn_at timestamptz not null default now(),
  offer text, tb text, rm_from text, rematch text, chat jsonb not null default '[]',
  owner uuid, want text, created timestamptz not null default now());
-- connection tracking: last time each player was heard from, and whether they closed the page
alter table games add column if not exists wseen timestamptz not null default now();
alter table games add column if not exists bseen timestamptz not null default now();
alter table games add column if not exists wq boolean not null default false;
alter table games add column if not exists bq boolean not null default false;
alter table games add column if not exists fen text;
create index if not exists games_live on games(status) where status in ('playing','waiting');
create index if not exists games_w on games(w) where status='playing';
create index if not exists games_b on games(b) where status='playing';

alter table profiles enable row level security;
alter table games enable row level security;     -- no policies: clients only use the functions below
drop policy if exists "read profiles" on profiles;
create policy "read profiles" on profiles for select to authenticated using (true);

create or replace function bump() returns trigger language plpgsql as $$ begin new.v:=old.v+1; return new; end $$;
drop trigger if exists games_v on games;
create trigger games_v before update on games for each row execute function bump();

-- old signatures from earlier versions
drop function if exists game_json(uuid),new_game(uuid,int),play_move(uuid,text),get_game(uuid),report_result(uuid,text),
  play_move(text,text,text,text,text);

create or replace function cls_of(base int, inc int) returns text language sql immutable as $$
  select case when base+40*inc<180 then 'bullet' when base+40*inc<480 then 'blitz' when base+40*inc<1500 then 'rapid' else 'classical' end $$;
create or replace function rt_of(uid uuid, c text) returns int language sql security definer set search_path=public as $$
  select (ratings->c->>'r')::int from profiles where id=uid $$;
create or replace function pub_of(uid uuid) returns jsonb language sql security definer set search_path=public as $$
  select jsonb_build_object('id',id,'name',name,'guest',false,'ratings',ratings,'w',w,'l',l,'d',d,'created',(extract(epoch from created)*1000)::bigint)
  from profiles where id=uid $$;
-- can side w (true=White) still deliver mate? Mirrors Chess.hasMaterial in the browser.
create or replace function has_mat(fen text, w boolean) returns boolean language sql immutable as $$
  with b as (select split_part(coalesce(fen,''),' ',1) s),
  o as (select regexp_replace(s,case when w then '[^PNBRQ]' else '[^pnbrq]' end,'','g') own,
               regexp_replace(s,case when w then '[^pnbrq]' else '[^PNBRQ]' end,'','g') opp from b)
  select case when coalesce(fen,'')='' then true when own ~* '[prq]' then true
    when length(own)>=2 then true when length(own)=1 then length(opp)>0 else false end from o $$;

-- ms since a player was last heard from; "online" = pinged in the last 9 s and did not close the page
create or replace function game_json(gid text) returns jsonb language sql security definer set search_path=public as $$
  select jsonb_build_object('id',g.id,'v',g.v,'tc',jsonb_build_object('base',g.base,'inc',g.inc),'rated',g.rated,'cls',g.cls,
    'status',g.status,'res',g.res,'why',g.why,'deltas',g.deltas,'post',g.post,
    'sans',to_jsonb(g.sans),'ucis',to_jsonb(g.ucis),'times',to_jsonb(g.ms),
    'w',case when g.w is null then null else jsonb_build_object('id',g.w,'name',g.wn,'r',(g.pre->>'w')::int,'guest',false,
      'online',g.wseen>now()-interval '9 seconds' and not g.wq,'gone',(extract(epoch from now()-g.wseen)*1000)::bigint) end,
    'b',case when g.b is null then null else jsonb_build_object('id',g.b,'name',g.bn,'r',(g.pre->>'b')::int,'guest',false,
      'online',g.bseen>now()-interval '9 seconds' and not g.bq,'gone',(extract(epoch from now()-g.bseen)*1000)::bigint) end,
    'turn',case when cardinality(g.ucis)%2=0 then 'w' else 'b' end,'cw',g.cw,'cb',g.cb,
    'el',case when g.status='playing' then extract(epoch from now()-g.turn_at)*1000 else 0 end,
    'offer',g.offer,'tb',g.tb,'rm_from',g.rm_from,'rematch',g.rematch,'chat',g.chat,'owner',g.owner,
    'grace',33000,'now',(extract(epoch from clock_timestamp())*1000)::bigint)
  from games g where g.id=gid $$;

create or replace function mk_game(a uuid,b uuid,bs int,ic int,rt boolean,own uuid,wantc text) returns text
language plpgsql security definer set search_path=public as $$
declare c text:=cls_of(bs,ic); nid text;
begin
  loop
    nid:=substr(md5(random()::text||clock_timestamp()::text),1,8);
    exit when not exists(select 1 from games where id=nid);
  end loop;
  insert into games(id,w,b,wn,bn,pre,base,inc,rated,cls,status,cw,cb,owner,want)
  values(nid,a,b,(select name from profiles where id=a),(select name from profiles where id=b),
    jsonb_build_object('w',rt_of(a,c),'b',rt_of(b,c)),bs,ic,rt,c,
    case when a is not null and b is not null then 'playing' else 'waiting' end,bs*1000,bs*1000,own,wantc);
  return nid;
end $$;

create or replace function end_game(gid text, r_ text, y_ text) returns void
language plpgsql security definer set search_path=public as $$
declare g games; n int; el float; cwn float; cbn float; sw float; ra jsonb; rb jsonb; ea float; dw int:=0; dl int:=0; k1 int; k2 int; dt jsonb; ps jsonb;
begin
  select * into g from games where id=gid for update;
  if not found or g.status='ended' then return; end if;
  n:=cardinality(g.ucis); el:=extract(epoch from now()-g.turn_at)*1000; cwn:=g.cw; cbn:=g.cb;
  if g.status='playing' and n>=2 then if n%2=0 then cwn:=greatest(g.cw-el,0); else cbn:=greatest(g.cb-el,0); end if; end if;
  if n>=2 and r_<>'*' and g.w is not null and g.b is not null then
    sw:=case r_ when '1-0' then 1 when '0-1' then 0 else .5 end;
    select ratings->g.cls into ra from profiles where id=g.w;
    select ratings->g.cls into rb from profiles where id=g.b;
    if g.rated and ra is not null and rb is not null then
      ea:=1/(1+power(10,((rb->>'r')::int-(ra->>'r')::int)/400.0));
      k1:=case when (ra->>'n')::int<20 then 40 when (ra->>'r')::int<2400 then 20 else 10 end;
      k2:=case when (rb->>'n')::int<20 then 40 when (rb->>'r')::int<2400 then 20 else 10 end;
      dw:=round(k1*(sw-ea))::int; dl:=round(k2*((1-sw)-(1-ea)))::int;
      dt:=jsonb_build_object('w',dw,'b',dl);
      ps:=jsonb_build_object('w',(ra->>'r')::int+dw,'b',(rb->>'r')::int+dl);
      update profiles set ratings=jsonb_set(ratings,array[g.cls],jsonb_build_object('r',(ra->>'r')::int+dw,'n',(ra->>'n')::int+1)) where id=g.w;
      update profiles set ratings=jsonb_set(ratings,array[g.cls],jsonb_build_object('r',(rb->>'r')::int+dl,'n',(rb->>'n')::int+1)) where id=g.b;
    end if;
    update profiles set w=w+(sw=1)::int, l=l+(sw=0)::int, d=d+(sw=.5)::int where id=g.w;
    update profiles set w=w+(sw=0)::int, l=l+(sw=1)::int, d=d+(sw=.5)::int where id=g.b;
  end if;
  update games set status='ended', res=r_, why=y_, deltas=dt, post=ps, cw=cwn, cb=cbn, offer=null, tb=null where id=gid;
end $$;

-- Settles a live game if something has run out: no first move (30 s), a flag, or a player who has been gone
-- longer than the 30-second reconnect window (33 s since their last ping; pings come every 3 s).
create or replace function resolve(gid text) returns void
language plpgsql security definer set search_path=public as $$
declare g games; n int; el float; t text; wa float; ba float; lost text; nm text;
begin
  select * into g from games where id=gid for update;
  if not found or g.status<>'playing' then return; end if;
  n:=cardinality(g.ucis); t:=case when n%2=0 then 'w' else 'b' end;
  el:=extract(epoch from now()-g.turn_at)*1000;
  wa:=extract(epoch from now()-g.wseen)*1000; ba:=extract(epoch from now()-g.bseen)*1000;
  if n<2 then
    if el>=30000 then perform end_game(gid,'*','aborted (no first move)'); return; end if;
  elsif el>=(case t when 'w' then g.cw else g.cb end) then
    if has_mat(g.fen, t='b') then
      perform end_game(gid, case t when 'w' then '0-1' else '1-0' end, (case t when 'w' then 'White' else 'Black' end)||' ran out of time');
    else perform end_game(gid,'1/2-1/2','timeout vs insufficient material'); end if;
    return;
  end if;
  if wa>=600000 and ba>=600000 then perform end_game(gid,'*','abandoned by both players'); return; end if;
  if wa>=33000 and ba<9000 and not g.bq then lost:='w';
  elsif ba>=33000 and wa<9000 and not g.wq then lost:='b'; end if;
  if lost is null then return; end if;
  nm:=case lost when 'w' then 'White' else 'Black' end;
  if n<2 then perform end_game(gid,'*','aborted ('||lower(nm)||' left)');
  elsif not has_mat(g.fen, lost='b') then perform end_game(gid,'1/2-1/2',nm||' left · draw by insufficient material');
  else perform end_game(gid, case lost when 'w' then '0-1' else '1-0' end, nm||' left the game'); end if;
end $$;

-- marks the caller as present in a game they play; if the caller had also been gone (both players lost
-- connection, e.g. a network blip on either side), the opponent's reconnect window restarts too
create or replace function touch(gid text) returns void
language plpgsql security definer set search_path=public as $$
declare g games; me text; mine timestamptz;
begin
  select * into g from games where id=gid and status='playing' for update;
  if not found then return; end if;
  me:=case when auth.uid()=g.w then 'w' when auth.uid()=g.b then 'b' end;
  if me is null then return; end if;
  mine:=case me when 'w' then g.wseen else g.bseen end;
  if me='w' then update games set wseen=now(), wq=false,
      bseen=case when mine<now()-interval '9 seconds' then greatest(bseen,now()-interval '3 seconds') else bseen end where id=gid;
  else update games set bseen=now(), bq=false,
      wseen=case when mine<now()-interval '9 seconds' then greatest(wseen,now()-interval '3 seconds') else wseen end where id=gid; end if;
end $$;

create or replace function sweep() returns int
language plpgsql security definer set search_path=public as $$
declare r record; k int:=0;
begin
  for r in select id from games where status='playing' and (turn_at<now()-interval '25 seconds'
      or wseen<now()-interval '30 seconds' or bseen<now()-interval '30 seconds') limit 300 loop
    perform resolve(r.id); k:=k+1;
  end loop;
  delete from games where status='ended' and created<now()-interval '1 day';
  delete from games where status='waiting' and created<now()-interval '12 hours';
  return k;
end $$;

create or replace function ensure_profile(n text) returns jsonb
language plpgsql security definer set search_path=public as $$
declare nm text; i int:=0;
begin
  if auth.uid() is null then raise exception 'login required'; end if;
  if not exists(select 1 from profiles where id=auth.uid()) then
    nm:=left(regexp_replace(coalesce(n,''),'[^A-Za-z0-9_-]','','g'),16);
    if length(nm)<3 then nm:='Player'; end if;
    loop
      begin
        insert into profiles(id,name) values(auth.uid(), case when i=0 then nm else nm||(1000+floor(random()*9000))::int end);
        exit;
      exception when unique_violation then i:=i+1; if i>10 then raise; end if;
      end;
    end loop;
  end if;
  return pub_of(auth.uid());
end $$;

create or replace function user_pub(nm text) returns jsonb language sql security definer set search_path=public as $$
  select pub_of(id) from profiles where lower(name)=lower(nm) $$;
create or replace function leaderboard(c text) returns jsonb language sql security definer set search_path=public as $$
  select coalesce(jsonb_agg(jsonb_build_object('name',name,'r',r,'n',n) order by r desc),'[]')
  from (select name,(ratings->c->>'r')::int r,(ratings->c->>'n')::int n from profiles
        where (ratings->c->>'n')::int>=5 order by 2 desc limit 50) q $$;
create or replace function stats() returns jsonb language sql security definer set search_path=public as $$
  select jsonb_build_object('playing',(select count(*) from games where status='playing'),
    'games',(select coalesce(sum(w+l+d),0)/2 from profiles),'players',(select count(*) from profiles)) $$;
create or replace function live_games() returns jsonb language sql security definer set search_path=public as $$
  select coalesce(jsonb_agg(q),'[]') from (select id,wn w,bn b,(pre->>'w')::int rw,(pre->>'b')::int rb,
    jsonb_build_object('base',base,'inc',inc) tc,rated,fen,ucis from games
    where status='playing' and cardinality(ucis)>=2 and wseen>now()-interval '40 seconds' and bseen>now()-interval '40 seconds'
    order by greatest((pre->>'w')::int,(pre->>'b')::int) desc nulls last limit 24) q $$;

-- settles stale games first, so a game someone walked away from never blocks them
create or replace function my_game() returns text
language plpgsql security definer set search_path=public as $$
declare r record;
begin
  if auth.uid() is null then return null; end if;
  for r in select id from games where status='playing' and auth.uid() in (w,b) loop perform resolve(r.id); end loop;
  return (select id from games where status='playing' and auth.uid() in (w,b) order by created desc limit 1);
end $$;
create or replace function get_game(gid text) returns jsonb
language plpgsql security definer set search_path=public as $$
begin
  if auth.uid() is null then return null; end if;
  perform resolve(gid);
  return game_json(gid);
end $$;
-- heartbeat: players call this every 3 s while a game is live
create or replace function game_ping(gid text) returns jsonb
language plpgsql security definer set search_path=public as $$
begin
  if auth.uid() is null then return null; end if;
  perform touch(gid);
  perform resolve(gid);
  return game_json(gid);
end $$;
-- sent when the page is closed or hidden; the 30-second reconnect window starts now
create or replace function game_bye(gid text) returns void
language plpgsql security definer set search_path=public as $$
begin
  update games set wseen=least(wseen,now()-interval '3 seconds'), wq=true where id=gid and status='playing' and w=auth.uid();
  update games set bseen=least(bseen,now()-interval '3 seconds'), bq=true where id=gid and status='playing' and b=auth.uid();
end $$;

create or replace function new_pair(opp uuid, bs int, ic int, rt boolean) returns text
language plpgsql security definer set search_path=public as $$
declare r record;
begin
  if auth.uid() is null or opp is null or opp=auth.uid() or not (bs between 15 and 10800 and ic between 0 and 180) then return null; end if;
  for r in select id from games where status='playing' and (auth.uid() in (w,b) or opp in (w,b)) loop perform resolve(r.id); end loop;
  if exists(select 1 from games where status='playing' and (auth.uid() in (w,b) or opp in (w,b))) then return null; end if;
  if random()<.5 then return mk_game(auth.uid(),opp,bs,ic,rt,null,null); end if;
  return mk_game(opp,auth.uid(),bs,ic,rt,null,null);
end $$;

create or replace function challenge(bs int, ic int, rt boolean, col text) returns text
language plpgsql security definer set search_path=public as $$
begin
  if auth.uid() is null or not (bs between 15 and 10800 and ic between 0 and 180) then return null; end if;
  if my_game() is not null then return null; end if;
  delete from games where status='waiting' and owner=auth.uid();
  return mk_game(null,null,bs,ic,rt,auth.uid(),case when col in ('w','b') then col else 'r' end);
end $$;

create or replace function join_game(gid text) returns jsonb
language plpgsql security definer set search_path=public as $$
declare g games; wh uuid; bl uuid;
begin
  if auth.uid() is null then return jsonb_build_object('error','login required'); end if;
  select * into g from games where id=gid for update;
  if not found then return jsonb_build_object('error','That game does not exist or has expired.'); end if;
  if g.status='waiting' and g.owner is distinct from auth.uid() then
    if my_game() is not null then return jsonb_build_object('error','Finish your current game first.'); end if;
    wh:=case g.want when 'w' then g.owner when 'b' then auth.uid() else (case when random()<.5 then g.owner else auth.uid() end) end;
    bl:=case when wh=g.owner then auth.uid() else g.owner end;
    update games set w=wh,b=bl,wn=(select name from profiles where id=wh),bn=(select name from profiles where id=bl),
      pre=jsonb_build_object('w',rt_of(wh,g.cls),'b',rt_of(bl,g.cls)),status='playing',turn_at=now(),
      wseen=now(),bseen=now(),wq=false,bq=false where id=gid;
  else
    perform touch(gid);
    perform resolve(gid);
  end if;
  return game_json(gid);
end $$;

create or replace function leave_game(gid text) returns void language sql security definer set search_path=public as $$
  delete from games where id=gid and status='waiting' and owner=auth.uid() $$;

-- p = number of moves the client saw before this one; makes retries after a dropped connection safe
create or replace function play_move(gid text, uci text, san text, rs text, wy text, p int default null, fn text default null) returns jsonb
language plpgsql security definer set search_path=public as $$
declare g games; col text; el float; n int; u text:=left(coalesce(uci,''),5);
begin
  if u !~ '^[a-h][1-8][a-h][1-8][qrbn]?$' then return jsonb_build_object('error','Illegal move.'); end if;
  select * into g from games where id=gid for update;
  if not found or g.status<>'playing' then return jsonb_build_object('error','Game is not in progress.'); end if;
  n:=cardinality(g.ucis);
  if p is not null and p<>n then
    if p=n-1 and g.ucis[n]=u then return game_json(gid); end if;   -- this move already arrived
    return jsonb_build_object('error','The position changed. Syncing…');
  end if;
  col:=case when n%2=0 then 'w' else 'b' end;
  if auth.uid() is distinct from (case col when 'w' then g.w else g.b end) then return jsonb_build_object('error','Not your turn.'); end if;
  perform touch(gid);
  el:=extract(epoch from now()-g.turn_at)*1000;
  if n>=2 then
    if el > (case col when 'w' then g.cw else g.cb end) then perform resolve(gid); return game_json(gid); end if;
    if col='w' then g.cw:=greatest(g.cw-el,1)+g.inc*1000; else g.cb:=greatest(g.cb-el,1)+g.inc*1000; end if;
  end if;
  update games set ucis=ucis||u, sans=sans||left(san,12), ms=ms||el::int, cw=g.cw, cb=g.cb, turn_at=now(), offer=null, tb=null,
    fen=case when length(fn) between 20 and 100 then fn else fen end where id=gid;
  if rs in ('1-0','0-1','1/2-1/2') then perform end_game(gid, rs, coalesce(left(wy,60),'game over')); end if;
  return game_json(gid);
end $$;

create or replace function game_act(gid text, k text, x boolean default false) returns jsonb
language plpgsql security definer set search_path=public as $$
declare g games; c text; o text; n int; t text;
begin
  select * into g from games where id=gid for update;
  if not found then return jsonb_build_object('error','Game not found.'); end if;
  c:=case when auth.uid()=g.w then 'w' when auth.uid()=g.b then 'b' end;
  if c is null then return jsonb_build_object('error','Not your game.'); end if;
  o:=case c when 'w' then 'b' else 'w' end; n:=cardinality(g.ucis); t:=case when n%2=0 then 'w' else 'b' end;
  if k='rematch' then
    if g.status='ended' and g.w is not null and g.b is not null then
      if g.rm_from is not null and g.rm_from<>c and g.rematch is null then
        update games set rematch=mk_game(g.b,g.w,g.base,g.inc,g.rated,null,null) where id=gid;
      elsif g.rm_from is null then update games set rm_from=c where id=gid; end if;
    end if;
    return game_json(gid);
  end if;
  if g.status<>'playing' then return game_json(gid); end if;
  perform touch(gid);
  if k='resign' then
    if n<2 then perform end_game(gid,'*','aborted');
    else perform end_game(gid, case c when 'w' then '0-1' else '1-0' end, (case c when 'w' then 'White' else 'Black' end)||' resigned'); end if;
  elsif k='abort' then if n<2 then perform end_game(gid,'*','aborted'); end if;
  elsif k='draw_offer' then if n>=2 and g.offer is distinct from o then update games set offer=c where id=gid; end if;
  elsif k='draw_accept' then if g.offer=o then perform end_game(gid,'1/2-1/2','draw agreed'); end if;
  elsif k='draw_decline' then if g.offer=o then update games set offer=null where id=gid; end if;
  elsif k='tb_offer' then
    if g.rated or n=0 then return jsonb_build_object('error','Takebacks are only for casual games with moves played.'); end if;
    if g.tb is distinct from o then update games set tb=c where id=gid; end if;
  elsif k='tb_accept' then
    if g.tb=o and n>0 then
      n:=least(n, case when t=c then 1 else 2 end);
      update games set ucis=ucis[1:cardinality(ucis)-n], sans=sans[1:cardinality(sans)-n], ms=ms[1:cardinality(ms)-n],
        tb=null, offer=null, turn_at=now(), fen=null where id=gid;
    end if;
  elsif k='tb_decline' then if g.tb=o then update games set tb=null where id=gid; end if;
  elsif k='claim' then perform resolve(gid);   -- flag, no-first-move or abandonment, all checked on the server clock
  end if;
  return game_json(gid);
end $$;

create or replace function game_chat(gid text, txt text) returns jsonb
language plpgsql security definer set search_path=public as $$
declare g games; nm text; c text; line jsonb;
begin
  if auth.uid() is null or coalesce(trim(txt),'')='' then return null; end if;
  select * into g from games where id=gid for update;
  select name into nm from profiles where id=auth.uid();
  if g.id is null or nm is null then return null; end if;
  c:=case when auth.uid()=g.w then 'w' when auth.uid()=g.b then 'b' else 's' end;
  line:=jsonb_build_object('n',nm,'c',c,'text',left(txt,200),'ts',(extract(epoch from clock_timestamp())*1000)::bigint);
  update games set chat=(select coalesce(jsonb_agg(e order by o),'[]') from
    (select e,o from jsonb_array_elements(g.chat||jsonb_build_array(line)) with ordinality as t(e,o) order by o desc limit 40) q) where id=gid;
  return game_json(gid);
end $$;

-- Internal helpers must not be callable from the browser.
revoke execute on function bump(),cls_of(int,int),rt_of(uuid,text),pub_of(uuid),game_json(text),resolve(text),touch(text),
  mk_game(uuid,uuid,int,int,boolean,uuid,text),end_game(text,text,text) from public,anon,authenticated;
grant execute on function sweep() to anon,authenticated;

-- settle abandoned games every minute even with nobody online (only if pg_cron is enabled)
do $$ begin
  if exists(select 1 from pg_extension where extname='pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname='tempo-sweep';
    perform cron.schedule('tempo-sweep','* * * * *','select public.sweep()');
  end if;
exception when others then raise notice 'pg_cron not scheduled: %', sqlerrm;
end $$;
