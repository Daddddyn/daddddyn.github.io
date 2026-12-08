// Supabase-backed replacement for Tempo's WebSocket/REST layer. Views use the same net.send / net.on / net.api.
// Database = source of truth (resume on any device); Realtime Broadcast = fast path; 4s poll = safety net.
const SUPABASE_URL='https://tgjmbzobfwgswarhupdh.supabase.co',SUPABASE_ANON_KEY='eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InRnam1iem9iZndnc3dhcmh1cGRoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY2NjEzMzEsImV4cCI6MjExMjIzNzMzMX0.V77Z5U0tbjlaJql8nZqPW3rPrFZzp9XFuDnoWOhuDxw';
const C=window.Chess,sb=window.supabase.createClient(SUPABASE_URL,SUPABASE_ANON_KEY);
const hs=new Map(),G=new Map(),CLS=['bullet','blitz','rapid','classical'];
let ME=null,site=null,mySeek=null,seekT=null,hosting=false,lastChat=0;
const rpc=async(f,a)=>{const{data,error}=await sb.rpc(f,a);if(error)throw new Error(error.message);return data};
const E=(t,d)=>net.emit(t,{t,...d});
const err=(msg,x)=>E('error',{msg,...x});

function replay(ucis){let st=C.fromFen(C.START);const keys=[C.key(st)];for(const u of ucis){st=C.apply(st,C.fromUci(st,u));keys.push(C.key(st))}return{st,keys}}
function deco(r){ // database row -> the snapshot shape the views expect
  const{st}=replay(r.ucis),n=r.ucis.length,el=r.el||0,clock={w:r.cw,b:r.cb};
  if(r.status==='playing'&&n>=2)clock[r.turn]-=el;
  clock.w=Math.max(0,Math.round(clock.w));clock.b=Math.max(0,Math.round(clock.b));
  const me=ME&&ME.id;
  return{...r,t:'game',fen:C.toFen(st),clock,color:r.w&&r.w.id===me?'w':r.b&&r.b.id===me?'b':null,spectators:0,
    abortIn:r.status==='playing'&&n<2?Math.max(0,30000-el):null,rematch:r.rematch||null,_st:st,_at:Date.now()};
}
function watch(id){
  if(G.has(id))return G.get(id);
  const e={s:null,ch:null};
  e.ch=sb.channel('g:'+id).on('broadcast',{event:'snap'},({payload})=>handle(payload)).subscribe();
  G.set(id,e);return e;
}
function unwatch(id){const e=G.get(id);if(e){sb.removeChannel(e.ch);G.delete(id)}}
function pub(id,r){const e=G.get(id);if(e&&e.ch)e.ch.send({type:'broadcast',event:'snap',payload:r});handle(r)}
function handle(r){
  if(!r||r.error)return;
  const e=G.get(r.id);if(!e)return;
  const old=e.s;if(old&&r.v<old.v)return;            // stale update (poll raced a newer move)
  const s=deco(r);e.s=s;
  if(!old){if(s.status==='waiting')return E('waiting',{id:s.id,tc:s.tc,rated:s.rated});return net.emit('game',s)}
  if(old.status==='waiting'&&s.status==='playing')return net.emit('game',s);
  const n=s.ucis.length,on=old.ucis.length,same=old.ucis.every((u,i)=>u===s.ucis[i]);
  if(n===on+1&&same){
    E('move',{id:s.id,san:s.sans[n-1],uci:s.ucis[n-1],fen:s.fen,clock:{w:Math.round(r.cw),b:Math.round(r.cb)},turn:s.turn,ply:n,now:r.now,check:C.inCheck(s._st)});
  }else if(n!==on||(n&&!same))net.emit('game',s);
  if(s.status==='ended'&&old.status!=='ended'){
    E('end',{id:s.id,res:s.res,why:s.why,deltas:s.deltas,clock:{w:Math.round(r.cw),b:Math.round(r.cb)},ratings:s.post});
    saveLocal(s);refreshMe();
  }
  if(n===on&&s.status==='playing')for(const[f,kind]of[['offer','draw'],['tb','takeback']]){
    if(s[f]!==old[f]){if(s[f])E('offer',{id:s.id,kind,from:s[f]});else if(old[f])E('offer',{id:s.id,kind,from:null,declined:true})}}
  for(const l of(s.chat||[]))if(l.ts>(old.chat&&old.chat.length?old.chat[old.chat.length-1].ts:0))E('chat',{id:s.id,...l});
  if(s.rm_from&&!old.rm_from)E('rematch_offer',{id:s.id,from:s.rm_from});
  if(s.rematch&&!old.rematch)E('rematch',{id:s.id,to:s.rematch});
}
async function refreshMe(){try{const u=await rpc('user_pub',{nm:ME.name});if(u){ME=u;net.user=u;net.emit('user',u)}}catch{}}
function saveLocal(s){ // keep finished games on this device so Analysis still works after the server drops them
  try{const k='tempo.games',m=JSON.parse(localStorage.getItem(k)||'{}');m[s.id]={pgn:pgnOf(s)};
    const ids=Object.keys(m);while(ids.length>60)delete m[ids.shift()];localStorage.setItem(k,JSON.stringify(m))}catch{}}
function pgnOf(s){
  const d=new Date(),p=x=>String(x).padStart(2,'0');
  return C.makePgn({Event:(s.rated?'Rated ':'Casual ')+s.cls+' game',Site:'Tempo',Date:`${d.getUTCFullYear()}.${p(d.getUTCMonth()+1)}.${p(d.getUTCDate())}`,
    White:s.w.name,Black:s.b.name,Result:s.res||'*',WhiteElo:s.w.r,BlackElo:s.b.r,TimeControl:s.tc.base+'+'+s.tc.inc,Termination:s.why||''},s.sans,s.res);
}
const act=async(id,k,x)=>{const o=await rpc('game_act',{gid:id,k,x:!!x});if(!o)return;if(o.error)return err(o.error);pub(id,o)};
const tcOk=m=>{const b=Math.round(+m.base),i=Math.round(+m.inc);return b>=15&&b<=10800&&i>=0&&i<=180?[b,i]:null};

function stopSeek(){clearInterval(seekT);mySeek=null;if(site)site.track({id:ME.id,name:ME.name})}
function match(){ // all clients sort seekers the same way; the earlier of each pair creates the game
  if(!mySeek||hosting)return;
  const l=Object.values(site.presenceState()).map(a=>a[0]).filter(x=>x.seek&&x.seek.key===mySeek.key)
    .sort((a,b)=>a.seek.since-b.seek.since||a.id.localeCompare(b.id));
  const i=l.findIndex(x=>x.id===ME.id);if(i<0||i%2||!l[i+1])return;
  hosting=true;const o=l[i+1],k=mySeek;
  rpc('new_pair',{opp:o.id,bs:k.base,ic:k.inc,rt:k.rated}).then(async id=>{
    hosting=false;if(!id||mySeek!==k)return;
    stopSeek();await site.send({type:'broadcast',event:'go',payload:{to:o.id,id}});E('matched',{id});
  }).catch(()=>{hosting=false});
}
const H={
  async seek(m){const t=tcOk(m);if(!t)return err('Invalid time control.');
    if(await rpc('my_game'))return err('Finish your current game first.');
    const[base,inc]=t;mySeek={base,inc,rated:!!m.rated,key:base+'+'+inc+(m.rated?'r':'c'),since:Date.now()};
    site.track({id:ME.id,name:ME.name,seek:mySeek});E('queue',{waited:0,range:75});
    clearInterval(seekT);seekT=setInterval(()=>mySeek&&E('queue',{waited:Math.round((Date.now()-mySeek.since)/1000),range:75}),1000);match()},
  unseek(){stopSeek();E('queue_off',{})},
  async challenge(m){const t=tcOk(m);if(!t)return err('Invalid time control.');
    const id=await rpc('challenge',{bs:t[0],ic:t[1],rt:!!m.rated,col:m.color});
    if(!id)return err('Finish your current game first.');E('challenge',{id})},
  async join(m){const id=String(m.id),e=watch(id);e.s=null;const r=await rpc('join_game',{gid:id});
    if(r.error){unwatch(id);return err(r.error,{fatal:1,id})}
    if(r.w&&r.b&&(r.w.id===ME.id||r.b.id===ME.id)){e.ch.send({type:'broadcast',event:'snap',payload:r})}
    handle(r)},
  leave(m){const id=String(m.id);unwatch(id);rpc('leave_game',{gid:id}).catch(()=>{})},
  async move(m){const e=G.get(String(m.id));if(!e||!e.s)return;const s=e.s,{st,keys}=replay(s.ucis),mv=C.fromUci(st,String(m.uci));
    if(!mv)return E('rejected',{id:s.id,msg:'Illegal move.',sans:s.ucis.length});
    const st2=C.apply(st,mv),r=C.status(st2,[...keys,C.key(st2)]);
    const o=await rpc('play_move',{gid:s.id,uci:C.uci(mv),san:C.san(st,mv),rs:r.over?r.res:null,wy:r.over?r.why:null});
    if(o.error)return E('rejected',{id:s.id,msg:o.error,sans:s.ucis.length});pub(s.id,o)},
  resign:m=>act(String(m.id),'resign'),abort:m=>act(String(m.id),'abort'),rematch:m=>act(String(m.id),'rematch'),
  draw:m=>act(String(m.id),'draw_'+m.a),takeback:m=>act(String(m.id),'tb_'+m.a),
  async chat(m){const t=String(m.text||'').replace(/[\u0000-\u001f\u007f<>]/g,'').trim().slice(0,200),n=Date.now();
    if(!t||n-lastChat<700||!G.has(String(m.id)))return;lastChat=n;const o=await rpc('game_chat',{gid:String(m.id),txt:t});if(o)pub(String(m.id),o)},
  live(){E('live',{games:[]})},ping(m){E('pong',{ts:m.ts,now:Date.now()})}
};
setInterval(async()=>{ // safety net: re-read live games (covers missed broadcasts, sleeping phones, opponent timeouts)
  for(const[id,e]of G){if(e.s&&e.s.status==='ended')continue;try{handle(await rpc('get_game',{gid:id}))}catch{}}},4000);
setInterval(()=>{ // flag-fall / no-first-move claims: the server verifies against its own clock
  const now=Date.now();
  for(const[id,e]of G){const s=e.s;if(!s||s.status!=='playing'||!s.color||now-(e.claimAt||0)<3000)continue;
    const n=s.ucis.length,gone=now-s._at;let due=false,x=false;
    if(n<2)due=gone>=(s.abortIn||0);else if(s.clock[s.turn]-gone<=0){due=true;x=!C.hasMaterial(s._st,s.turn==='w'?false:true)}
    if(due){e.claimAt=now;act(id,'claim',x).catch(()=>{})}}
},500);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)for(const id of G.keys())rpc('get_game',{gid:id}).then(handle).catch(()=>{})});

function loginScreen(){
  const d=document.createElement('div');d.style.cssText='position:fixed;inset:0;display:grid;place-items:center;background:#111113;color:#fff;z-index:99;text-align:center;font:16px system-ui,sans-serif';
  d.innerHTML='<div><h1 style="margin:0 0 8px">♞ Tempo</h1><p style="opacity:.7;margin:0 0 20px">Free chess. Sign in once and play on any device.</p><button id="gl" style="padding:12px 22px;font-size:16px;border:0;border-radius:10px;cursor:pointer">Sign in with Google</button></div>';
  document.body.append(d);
  d.querySelector('#gl').onclick=()=>sb.auth.signInWithOAuth({provider:'google',options:{redirectTo:location.origin+'/'}});
}
export const net={user:null,token:null,ws:null,open:false,online:0,
  on(t,f){if(!hs.has(t))hs.set(t,new Set());hs.get(t).add(f);return()=>hs.get(t).delete(f)},
  emit(t,d){hs.get(t)&&hs.get(t).forEach(f=>{try{f(d)}catch(e){console.error(e)}})},
  send(o){if(!ME||!o||!H[o.t])return false;Promise.resolve(H[o.t](o)).catch(e=>err(e.message||'Something went wrong.'));return true},
  setAuth(){},
  async logout(){await sb.auth.signOut();location.href='/'},
  async api(path,body){
    const u=new URL(path,'http://x'),p=u.pathname,nf=(m,s=404)=>Object.assign(new Error(m),{status:s});
    if(p==='/api/leaderboard'){const c=CLS.includes(u.searchParams.get('c'))?u.searchParams.get('c'):'blitz';
      return{c,rows:await rpc('leaderboard',{c}),note:'Only players with 5+ rated games in this category.'}}
    if(p.startsWith('/api/user/')){const r=await rpc('user_pub',{nm:decodeURIComponent(p.slice(10))});if(!r)throw nf('No such player.');return{user:r,online:false,recent:[]}}
    if(p==='/api/live')return{games:[]};
    if(p==='/api/stats'){const s=await rpc('stats');return{online:net.online,playing:s.playing,seeking:Object.values(site?site.presenceState():{}).filter(a=>a[0].seek).length,games:s.games,players:s.players}}
    if(p==='/api/explorer')return{moves:[],total:0,source:'The opening explorer is not available in this version.'};
    if(p.startsWith('/api/game/')){const id=p.slice(10);
      try{const l=JSON.parse(localStorage.getItem('tempo.games')||'{}')[id];if(l)return{game:{id},pgn:l.pgn}}catch{}
      const r=await rpc('get_game',{gid:id});if(!r||r.error||!r.w||!r.b)throw nf('Game not found (it is only kept on the server for a day).');
      const s=deco(r);return{game:{id},pgn:pgnOf(s)}}
    throw nf('not found');
  },
  async init(){
    const{data:{session}}=await sb.auth.getSession();
    if(!session){loginScreen();return new Promise(()=>{})}
    const u=session.user,md=u.user_metadata||{};
    ME=await rpc('ensure_profile',{n:(md.full_name||md.name||(u.email||'').split('@')[0]||'Player').split(' ')[0]});
    this.user=ME;this.open=true;
    site=sb.channel('site',{config:{presence:{key:ME.id}}})
      .on('presence',{event:'sync'},()=>{this.online=Object.keys(site.presenceState()).length;E('online',{n:this.online});match()})
      .on('broadcast',{event:'go'},({payload:p})=>{if(mySeek&&p.to===ME.id){stopSeek();E('matched',{id:p.id})}})
      .subscribe(s=>{if(s==='SUBSCRIBED')site.track(mySeek?{id:ME.id,name:ME.name,seek:mySeek}:{id:ME.id,name:ME.name})});
    this.emit('open');this.emit('user',ME);
    rpc('my_game').then(id=>{if(id)setTimeout(()=>E('resume',{id}),300)}).catch(()=>{});
    return ME;
  }};
