-- Tempo on Supabase. Run once: Supabase -> SQL Editor -> New query -> paste -> Run. Safe to re-run
-- (it resets tables, so ratings from earlier tests are cleared).
drop function if exists game_json(uuid),new_game(uuid,int),play_move(uuid,text),get_game(uuid),report_result(uuid,text),ensure_profile(text);
drop table if exists games cascade; drop table if exists profiles cascade;

create table profiles(
  id uuid primary key references auth.users on delete cascade,
  name text not null,
  ratings jsonb not null default '{"bullet":{"r":1200,"n":0},"blitz":{"r":1200,"n":0},"rapid":{"r":1200,"n":0},"classical":{"r":1200,"n":0}}',
  w int not null default 0, l int not null default 0, d int not null default 0,
  created timestamptz not null default now());
create unique index profiles_name on profiles(lower(name));
create table games(   -- live games + finished ones kept up to 1 day (for rematch / quick review)
  id text primary key, v int not null default 0,
  w uuid, b uuid, wn text, bn text, pre jsonb not null default '{}', post jsonb,
  base int not null, inc int not null, rated boolean not null, cls text not null,
  status text not null default 'playing', res text, why text, deltas jsonb,
  ucis text[] not null default '{}', sans text[] not null default '{}', ms int[] not null default '{}',
  cw float not null, cb float not null, turn_at timestamptz not null default now(),
  offer text, tb text, rm_from text, rematch text, chat jsonb not null default '[]',
  owner uuid, want text, created timestamptz not null default now());
alter table profiles enable row level security;
alter table games enable row level security;     -- no policies: clients only use the functions below
create policy "read profiles" on profiles for select to authenticated using (true);
create function bump() returns trigger language plpgsql as $$ begin new.v:=old.v+1; return new; end $$;
create trigger games_v before update on games for each row execute function bump();

create function cls_of(base int, inc int) returns text language sql immutable as $$
  select case when base+40*inc<180 then 'bullet' when base+40*inc<480 then 'blitz' when base+40*inc<1500 then 'rapid' else 'classical' end $$;
create function rt_of(uid uuid, c text) returns int language sql security definer set search_path=public as $$
  select (ratings->c->>'r')::int from profiles where id=uid $$;
create function pub_of(uid uuid) returns jsonb language sql security definer set search_path=public as $$
  select jsonb_build_object('id',id,'name',name,'guest',false,'ratings',ratings,'w',w,'l',l,'d',d,'created',(extract(epoch from created)*1000)::bigint)
  from profiles where id=uid $$;
create function game_json(gid text) returns jsonb language sql security definer set search_path=public as $$
  select jsonb_build_object('id',g.id,'v',g.v,'tc',jsonb_build_object('base',g.base,'inc',g.inc),'rated',g.rated,'cls',g.cls,
    'status',g.status,'res',g.res,'why',g.why,'deltas',g.deltas,'post',g.post,
    'sans',to_jsonb(g.sans),'ucis',to_jsonb(g.ucis),'times',to_jsonb(g.ms),
    'w',case when g.w is null then null else jsonb_build_object('id',g.w,'name',g.wn,'r',(g.pre->>'w')::int,'guest',false,'online',true) end,
    'b',case when g.b is null then null else jsonb_build_object('id',g.b,'name',g.bn,'r',(g.pre->>'b')::int,'guest',false,'online',true) end,
    'turn',case when cardinality(g.ucis)%2=0 then 'w' else 'b' end,'cw',g.cw,'cb',g.cb,
    'el',case when g.status='playing' then extract(epoch from now()-g.turn_at)*1000 else 0 end,
    'offer',g.offer,'tb',g.tb,'rm_from',g.rm_from,'rematch',g.rematch,'chat',g.chat,'owner',g.owner,
    'now',(extract(epoch from clock_timestamp())*1000)::bigint)
  from games g where g.id=gid $$;

create function mk_game(a uuid,b uuid,bs int,ic int,rt boolean,own uuid,wantc text) returns text
language plpgsql security definer set search_path=public as $$
declare c text:=cls_of(bs,ic); nid text:=substr(md5(random()::text||clock_timestamp()::text),1,8);
begin
  insert into games(id,w,b,wn,bn,pre,base,inc,rated,cls,status,cw,cb,owner,want)
  values(nid,a,b,(select name from profiles where id=a),(select name from profiles where id=b),
    jsonb_build_object('w',rt_of(a,c),'b',rt_of(b,c)),bs,ic,rt,c,
    case when a is not null and b is not null then 'playing' else 'waiting' end,bs*1000,bs*1000,own,wantc);
  return nid;
end $$;

create function end_game(gid text, r_ text, y_ text) returns void
language plpgsql security definer set search_path=public as $$
declare g games; n int; el float; cwn float; cbn float; sw float; ra jsonb; rb jsonb; ea float; dw int:=0; dl int:=0; k1 int; k2 int; dt jsonb; ps jsonb;
begin
  select * into g from games where id=gid;
  if not found or g.status='ended' then return; end if;
  n:=cardinality(g.ucis); el:=extract(epoch from now()-g.turn_at)*1000; cwn:=g.cw; cbn:=g.cb;
  if n>=2 then if n%2=0 then cwn:=greatest(g.cw-el,0); else cbn:=greatest(g.cb-el,0); end if; end if;
  if n>=2 and r_<>'*' then
    sw:=case r_ when '1-0' then 1 when '0-1' then 0 else .5 end;
    select ratings->g.cls into ra from profiles where id=g.w;
    select ratings->g.cls into rb from profiles where id=g.b;
    if g.rated then
      ea:=1/(1+power(10,((rb->>'r')::int-(ra->>'r')::int)/400.0));
      k1:=case when (ra->>'n')::int<20 then 40 when (ra->>'r')::int<2400 then 20 else 10 end;
      k2:=case when (rb->>'n')::int<20 then 40 when (rb->>'r')::int<2400 then 20 else 10 end;
      dw:=round(k1*(sw-ea))::int; dl:=round(k2*((1-sw)-(1-ea)))::int;
      dt:=jsonb_build_object('w',dw,'b',dl);
      ps:=jsonb_build_object('w',(ra->>'r')::int+dw,'b',(rb->>'r')::int+dl);
    end if;
    update profiles set ratings=jsonb_set(ratings,array[g.cls],jsonb_build_object('r',(ra->>'r')::int+dw,'n',(ra->>'n')::int+1)),
      w=w+(sw=1)::int, l=l+(sw=0)::int, d=d+(sw=.5)::int where id=g.w;
    update profiles set ratings=jsonb_set(ratings,array[g.cls],jsonb_build_object('r',(rb->>'r')::int+dl,'n',(rb->>'n')::int+1)),
      w=w+(sw=0)::int, l=l+(sw=1)::int, d=d+(sw=.5)::int where id=g.b;
  end if;
  update games set status='ended', res=r_, why=y_, deltas=dt, post=ps, cw=cwn, cb=cbn, offer=null, tb=null where id=gid;
end $$;

create function ensure_profile(n text) returns jsonb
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

create function user_pub(nm text) returns jsonb language sql security definer set search_path=public as $$
  select pub_of(id) from profiles where lower(name)=lower(nm) $$;
create function leaderboard(c text) returns jsonb language sql security definer set search_path=public as $$
  select coalesce(jsonb_agg(jsonb_build_object('name',name,'r',r,'n',n) order by r desc),'[]')
  from (select name,(ratings->c->>'r')::int r,(ratings->c->>'n')::int n from profiles
        where (ratings->c->>'n')::int>=5 order by 2 desc limit 50) q $$;
create function stats() returns jsonb language sql security definer set search_path=public as $$
  select jsonb_build_object('playing',(select count(*) from games where status='playing'),
    'games',(select coalesce(sum(w+l+d),0)/2 from profiles),'players',(select count(*) from profiles)) $$;
create function my_game() returns text language sql security definer set search_path=public as $$
  select id from games where status='playing' and auth.uid() in (w,b) limit 1 $$;
create function get_game(gid text) returns jsonb language sql security definer set search_path=public as $$
  select case when auth.uid() is null then null else game_json(gid) end $$;

create function new_pair(opp uuid, bs int, ic int, rt boolean) returns text
language plpgsql security definer set search_path=public as $$
begin
  if auth.uid() is null or opp=auth.uid() or not (bs between 15 and 10800 and ic between 0 and 180) then return null; end if;
  delete from games where created < now()-interval '1 day';
  if exists(select 1 from games where status='playing' and (auth.uid() in (w,b) or opp in (w,b))) then return null; end if;
  if random()<.5 then return mk_game(auth.uid(),opp,bs,ic,rt,null,null); end if;
  return mk_game(opp,auth.uid(),bs,ic,rt,null,null);
end $$;

create function challenge(bs int, ic int, rt boolean, col text) returns text
language plpgsql security definer set search_path=public as $$
begin
  if auth.uid() is null or not (bs between 15 and 10800 and ic between 0 and 180) then return null; end if;
  if exists(select 1 from games where status='playing' and auth.uid() in (w,b)) then return null; end if;
  delete from games where status='waiting' and owner=auth.uid();
  return mk_game(null,null,bs,ic,rt,auth.uid(),case when col in ('w','b') then col else 'r' end);
end $$;

create function join_game(gid text) returns jsonb
language plpgsql security definer set search_path=public as $$
declare g games; wh uuid; bl uuid;
begin
  if auth.uid() is null then return jsonb_build_object('error','login required'); end if;
  select * into g from games where id=gid for update;
  if not found then return jsonb_build_object('error','That game does not exist or has expired.'); end if;
  if g.status='waiting' and g.owner is distinct from auth.uid() then
    if exists(select 1 from games where status='playing' and auth.uid() in (w,b)) then
      return jsonb_build_object('error','Finish your current game first.'); end if;
    wh:=case g.want when 'w' then g.owner when 'b' then auth.uid() else (case when random()<.5 then g.owner else auth.uid() end) end;
    bl:=case when wh=g.owner then auth.uid() else g.owner end;
    update games set w=wh,b=bl,wn=(select name from profiles where id=wh),bn=(select name from profiles where id=bl),
      pre=jsonb_build_object('w',rt_of(wh,g.cls),'b',rt_of(bl,g.cls)),status='playing',turn_at=now() where id=gid;
  end if;
  return game_json(gid);
end $$;

create function leave_game(gid text) returns void language sql security definer set search_path=public as $$
  delete from games where id=gid and status='waiting' and owner=auth.uid() $$;

create function play_move(gid text, uci text, san text, rs text, wy text) returns jsonb
language plpgsql security definer set search_path=public as $$
declare g games; col text; el float; n int;
begin
  select * into g from games where id=gid for update;
  if not found or g.status<>'playing' then return jsonb_build_object('error','Game is not in progress.'); end if;
  n:=cardinality(g.ucis); col:=case when n%2=0 then 'w' else 'b' end;
  if auth.uid() is distinct from (case col when 'w' then g.w else g.b end) then return jsonb_build_object('error','Not your turn.'); end if;
  el:=extract(epoch from now()-g.turn_at)*1000;
  if n>=2 then
    if el > (case col when 'w' then g.cw else g.cb end) then
      perform end_game(gid, case col when 'w' then '0-1' else '1-0' end, (case col when 'w' then 'White' else 'Black' end)||' ran out of time');
      return game_json(gid);
    end if;
    if col='w' then g.cw:=greatest(g.cw-el,1)+g.inc*1000; else g.cb:=greatest(g.cb-el,1)+g.inc*1000; end if;
  end if;
  update games set ucis=ucis||left(uci,5), sans=sans||left(san,12), ms=ms||el::int, cw=g.cw, cb=g.cb, turn_at=now(), offer=null, tb=null where id=gid;
  if rs in ('1-0','0-1','1/2-1/2') then perform end_game(gid, rs, coalesce(left(wy,60),'game over')); end if;
  return game_json(gid);
end $$;

create function game_act(gid text, k text, x boolean default false) returns jsonb
language plpgsql security definer set search_path=public as $$
declare g games; c text; o text; n int; el float; t text;
begin
  select * into g from games where id=gid for update;
  if not found then return jsonb_build_object('error','Game not found.'); end if;
  c:=case when auth.uid()=g.w then 'w' when auth.uid()=g.b then 'b' end;
  if c is null then return jsonb_build_object('error','Not your game.'); end if;
  o:=case c when 'w' then 'b' else 'w' end; n:=cardinality(g.ucis);
  el:=extract(epoch from now()-g.turn_at)*1000; t:=case when n%2=0 then 'w' else 'b' end;
  if k='rematch' then
    if g.status='ended' then
      if g.rm_from is not null and g.rm_from<>c and g.rematch is null then
        update games set rematch=mk_game(g.b,g.w,g.base,g.inc,g.rated,null,null) where id=gid;
      elsif g.rm_from is null then update games set rm_from=c where id=gid; end if;
    end if;
    return game_json(gid);
  end if;
  if g.status<>'playing' then return game_json(gid); end if;
  if k='resign' then
    if n<2 then perform end_game(gid,'*','aborted');
    else perform end_game(gid, case c when 'w' then '0-1' else '1-0' end, (case c when 'w' then 'White' else 'Black' end)||' resigned'); end if;
  elsif k='abort' then if n<2 then perform end_game(gid,'*','aborted'); end if;
  elsif k='draw_offer' then if g.offer is distinct from o then update games set offer=c where id=gid; end if;
  elsif k='draw_accept' then if g.offer=o then perform end_game(gid,'1/2-1/2','draw agreed'); end if;
  elsif k='draw_decline' then if g.offer=o then update games set offer=null where id=gid; end if;
  elsif k='tb_offer' then
    if g.rated or n=0 then return jsonb_build_object('error','Takebacks are only for casual games with moves played.'); end if;
    if g.tb is distinct from o then update games set tb=c where id=gid; end if;
  elsif k='tb_accept' then
    if g.tb=o then
      n:=least(n, case when t=c then 1 else 2 end);
      update games set ucis=ucis[1:cardinality(ucis)-n], sans=sans[1:cardinality(sans)-n], ms=ms[1:cardinality(ms)-n], tb=null, offer=null, turn_at=now() where id=gid;
    end if;
  elsif k='tb_decline' then if g.tb=o then update games set tb=null where id=gid; end if;
  elsif k='claim' then   -- timeout / no-first-move abort, checked against the server clock
    if n<2 then
      if el>=30000 then perform end_game(gid,'*','aborted (no first move)'); end if;
    elsif el>=(case t when 'w' then g.cw else g.cb end) then
      perform end_game(gid, case when x then '1/2-1/2' when t='w' then '0-1' else '1-0' end,
        case when x then 'timeout vs insufficient material' else (case t when 'w' then 'White' else 'Black' end)||' ran out of time' end);
    end if;
  end if;
  return game_json(gid);
end $$;

create function game_chat(gid text, txt text) returns jsonb
language plpgsql security definer set search_path=public as $$
declare g games; nm text; c text; line jsonb;
begin
  if auth.uid() is null then return null; end if;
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
revoke execute on function bump(),cls_of(int,int),rt_of(uuid,text),pub_of(uuid),game_json(text),
  mk_game(uuid,uuid,int,int,boolean,uuid,text),end_game(text,text,text) from public,anon,authenticated;
