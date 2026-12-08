// Supabase-backed network layer. Views use net.send / net.on / net.api.
// Database = source of truth (resume on any device). Realtime broadcast = fast path.
// Players heartbeat every 3 s (game_ping); anyone silent for 33 s (30 s after they leave) loses on the server clock.
const SUPABASE_URL='https://tgjmbzobfwgswarhupdh.supabase.co',SUPABASE_ANON_KEY='eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InRnam1iem9iZndnc3dhcmh1cGRoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY2NjEzMzEsImV4cCI6MjExMjIzNzMzMX0.V77Z5U0tbjlaJql8nZqPW3rPrFZzp9XFuDnoWOhuDxw';
const C=window.Chess,sb=window.supabase.createClient(SUPABASE_URL,SUPABASE_ANON_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
const hs=new Map(),G=new Map(),CLS=['bullet','blitz','rapid','classical'],PING=3000,GRACE=33000;
let ME=null,site=null,mySeek=null,seekT=null,hosting=false,lastChat=0,token=null,conn=true,failN=0;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const E=(t,d)=>net.emit(t,{t,...d});
const err=(msg,x)=>E('error',{msg,...x});
const netErr=e=>!e||/fetch|network|load failed|timeout|aborted|offline|503|502|504/i.test(String(e.message||e));
function setConn(ok){if(ok){failN=0;if(!conn){conn=true;E('conn',{ok:true});resync()}}else if(conn&&++failN>=2){conn=false;E('conn',{ok:false})}}
async function rpc(f,a,{tries=1,timeout=12000}={}){
  for(let i=0;;i++){
    try{const ctl=new AbortController(),tm=setTimeout(()=>ctl.abort(),timeout);
      let res;try{res=await sb.rpc(f,a).abortSignal(ctl.signal)}finally{clearTimeout(tm)}const{data,error}=res;
      if(error){if(netErr(error))throw Object.assign(new Error(error.message||'Network error'),{net:1});throw new Error(error.message)}
      setConn(true);return data}
    catch(e){const isNet=e.net||e.name==='AbortError'||netErr(e);if(isNet)setConn(false);
      if(!isNet||i>=tries-1)throw isNet?Object.assign(new Error('Connection problem. Retrying…'),{net:1}):e;await sleep(Math.min(4000,500*2**i))}}
}

function replay(ucis){let st=C.fromFen(C.START);const keys=[C.key(st)];for(const u of ucis){const m=C.fromUci(st,u);if(!m)break;st=C.apply(st,m);keys.push(C.key(st))}return{st,keys}}
function deco(r){ // database row -> the snapshot shape the views expect
  const{st}=replay(r.ucis),n=r.ucis.length,el=r.el||0,clock={w:r.cw,b:r.cb};
  if(r.status==='playing'&&n>=2)clock[r.turn]-=el;
  clock.w=Math.max(0,Math.round(clock.w));clock.b=Math.max(0,Math.round(clock.b));
  const me=ME&&ME.id;
  return{...r,t:'game',fen:C.toFen(st),clock,color:r.w&&r.w.id===me?'w':r.b&&r.b.id===me?'b':null,spectators:0,
    abortIn:r.status==='playing'&&n<2?Math.max(0,30000-el):null,rematch:r.rematch||null,_st:st,_at:Date.now()};
}
function presOf(s){const p=c=>s[c]?{online:!!s[c].online,gone:s[c].gone||0,at:s._at}:null;return{w:p('w'),b:p('b')}}
function watch(id){
  if(G.has(id))return G.get(id);
  const e={s:null,ch:null,pingAt:0,live:true};G.set(id,e);sub(id,e);return e;
}
function sub(id,e){ // (re)subscribe the game channel; Supabase rejoins by itself on most drops, this covers the rest
  if(e.ch)try{sb.removeChannel(e.ch)}catch{}
  const ch=sb.channel('g:'+id,{config:{broadcast:{self:false},presence:{key:ME.id}}});e.ch=ch;
  ch.on('broadcast',{event:'snap'},({payload})=>handle(payload))
    .on('presence',{event:'sync'},()=>{const s=e.s;if(!s)return;const ids=Object.keys(ch.presenceState()),pl=[s.w&&s.w.id,s.b&&s.b.id];
      E('spectators',{id,n:ids.filter(x=>!pl.includes(x)).length})})
    .subscribe(st=>{if(st==='SUBSCRIBED'){ch.track({at:Date.now()}).catch(()=>{})}
      else if((st==='CHANNEL_ERROR'||st==='TIMED_OUT')&&G.get(id)===e&&e.ch===ch)setTimeout(()=>{if(G.get(id)===e&&e.ch===ch)sub(id,e)},2500)});
}
function unwatch(id){const e=G.get(id);if(e){try{sb.removeChannel(e.ch)}catch{}G.delete(id)}}
function pub(id,r){const e=G.get(id);if(e&&e.ch&&r&&!r.error)e.ch.send({type:'broadcast',event:'snap',payload:r}).catch(()=>{});handle(r)}
function handle(r){
  if(!r||r.error)return;
  const e=G.get(r.id);if(!e)return;
  const old=e.s;if(old&&r.v<old.v)return;            // stale update (an older reply arrived late)
  const s=deco(r);e.s=s;
  if(!old){if(s.status==='waiting')return E('waiting',{id:s.id,tc:s.tc,rated:s.rated});return net.emit('game',s)}
  if(old.status==='waiting'&&s.status==='playing')return net.emit('game',s);
  if(s.status==='waiting')return;
  const n=s.ucis.length,on=old.ucis.length,same=old.ucis.every((u,i)=>u===s.ucis[i]);
  if(n===on+1&&same){
    E('move',{id:s.id,san:s.sans[n-1],uci:s.ucis[n-1],fen:s.fen,clock:s.clock,turn:s.turn,ply:n,now:r.now,check:C.inCheck(s._st)});
  }else if(n!==on||(n&&!same))net.emit('game',s);
  else if(s.status==='playing')E('clock',{id:s.id,clock:s.clock,ply:n});   // resync clocks on every heartbeat
  E('presence',{id:s.id,...presOf(s)});
  if(s.status==='ended'&&old.status!=='ended'){
    E('end',{id:s.id,res:s.res,why:s.why,deltas:s.deltas,clock:{w:Math.round(r.cw),b:Math.round(r.cb)},ratings:s.post});
    saveLocal(s);refreshMe();
  }
  if(n===on&&s.status==='playing')for(const[f,kind]of[['offer','draw'],['tb','takeback']]){
    if(s[f]!==old[f]){if(s[f])E('offer',{id:s.id,kind,from:s[f]});else if(old[f])E('offer',{id:s.id,kind,from:null,declined:true})}}
  const lastTs=old.chat&&old.chat.length?old.chat[old.chat.length-1].ts:0;
  for(const l of(s.chat||[]))if(l.ts>lastTs)E('chat',{id:s.id,...l});
  if(s.rm_from&&!old.rm_from)E('rematch_offer',{id:s.id,from:s.rm_from});
  if(s.rematch&&!old.rematch)E('rematch',{id:s.id,to:s.rematch});
}
async function refreshMe(){try{const u=await rpc('user_pub',{nm:ME.name},{tries:3});if(u){ME=u;net.user=u;net.emit('user',u)}}catch{}}
function saveLocal(s){ // keep finished games on this device so Analysis still works after the server drops them
  try{if(!s.w||!s.b||!s.sans.length)return;const k='tempo.games',m=JSON.parse(localStorage.getItem(k)||'{}');m[s.id]={pgn:pgnOf(s)};
    const ids=Object.keys(m);while(ids.length>60)delete m[ids.shift()];localStorage.setItem(k,JSON.stringify(m))}catch{}}
function pgnOf(s){
  const d=new Date(),p=x=>String(x).padStart(2,'0');
  return C.makePgn({Event:(s.rated?'Rated ':'Casual ')+s.cls+' game',Site:'Tempo',Date:`${d.getUTCFullYear()}.${p(d.getUTCMonth()+1)}.${p(d.getUTCDate())}`,
    White:s.w.name,Black:s.b.name,Result:s.res||'*',WhiteElo:s.w.r,BlackElo:s.b.r,TimeControl:s.tc.base+'+'+s.tc.inc,Termination:s.why||''},s.sans,s.res);
}
const act=async(id,k,x)=>{const o=await rpc('game_act',{gid:id,k,x:!!x},{tries:k==='claim'?1:3});if(!o)return;if(o.error)return err(o.error);pub(id,o)};
const tcOk=m=>{const b=Math.round(+m.base),i=Math.round(+m.inc);return b>=15&&b<=10800&&i>=0&&i<=180?[b,i]:null};

function stopSeek(){clearInterval(seekT);mySeek=null;if(site)site.track({id:ME.id,name:ME.name}).catch(()=>{})}
function match(){ // all clients sort seekers the same way; the earlier of each pair creates the game
  if(!mySeek||hosting||!site)return;
  const l=Object.values(site.presenceState()).map(a=>a[0]).filter(x=>x&&x.seek&&x.seek.key===mySeek.key)
    .sort((a,b)=>a.seek.since-b.seek.since||a.id.localeCompare(b.id));
  const i=l.findIndex(x=>x.id===ME.id);if(i<0||i%2||!l[i+1])return;
  hosting=true;const o=l[i+1],k=mySeek;
  rpc('new_pair',{opp:o.id,bs:k.base,ic:k.inc,rt:k.rated},{tries:2}).then(async id=>{
    hosting=false;if(!id||mySeek!==k)return;
    stopSeek();await site.send({type:'broadcast',event:'go',payload:{to:o.id,id}}).catch(()=>{});E('matched',{id});
  }).catch(()=>{hosting=false});
}
async function resync(){ // after a reconnect: re-read every game we hold, and our own seek
  for(const id of G.keys())rpc('get_game',{gid:id}).then(handle).catch(()=>{});
  if(site&&mySeek)site.track({id:ME.id,name:ME.name,seek:mySeek}).catch(()=>{});
}
function bye(){ // page is going away: start the opponent's 30 s reconnect window right now
  if(!token)return;
  for(const[id,e]of G){const s=e.s;if(!s||s.status!=='playing'||!s.color)continue;
    try{fetch(SUPABASE_URL+'/rest/v1/rpc/game_bye',{method:'POST',keepalive:true,
      headers:{apikey:SUPABASE_ANON_KEY,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({gid:id})})}catch{}}
}
const H={
  async seek(m){const t=tcOk(m);if(!t)return err('Invalid time control.');
    if(await rpc('my_game',{},{tries:2}))return err('Finish your current game first.');
    const[base,inc]=t;mySeek={base,inc,rated:!!m.rated,key:base+'+'+inc+(m.rated?'r':'c'),since:Date.now()};
    site.track({id:ME.id,name:ME.name,seek:mySeek}).catch(()=>{});E('queue',{waited:0});
    clearInterval(seekT);let n=0;seekT=setInterval(async()=>{if(!mySeek)return;E('queue',{waited:Math.round((Date.now()-mySeek.since)/1000)});
      if(++n%3)return;match(); // fallback: if the "go" broadcast was missed, the game is still in the database
      try{const id=await rpc('my_game');if(id&&mySeek){stopSeek();E('matched',{id})}}catch{}},1000);match()},
  unseek(){stopSeek();E('queue_off',{})},
  async challenge(m){const t=tcOk(m);if(!t)return err('Invalid time control.');
    const id=await rpc('challenge',{bs:t[0],ic:t[1],rt:!!m.rated,col:m.color},{tries:2});
    if(!id)return err('Finish your current game first.');E('challenge',{id})},
  async join(m){const id=String(m.id),e=watch(id);e.s=null;let r;
    try{r=await rpc('join_game',{gid:id},{tries:4})}catch(x){if(G.get(id)===e)setTimeout(()=>G.get(id)===e&&H.join(m).catch(()=>{}),3000);throw x}
    if(!r||r.error){unwatch(id);return err(r?r.error:'Game not found.',{fatal:1,id})}
    handle(r);if(r.w&&r.b&&(r.w.id===ME.id||r.b.id===ME.id))pub(id,r)},
  leave(m){const id=String(m.id),e=G.get(id);
    if(e&&e.s&&e.s.status==='waiting'&&e.s.owner===ME.id)rpc('leave_game',{gid:id}).catch(()=>{});
    else if(e&&e.s&&e.s.status==='playing'&&e.s.color)rpc('game_bye',{gid:id}).catch(()=>{});
    unwatch(id)},
  async move(m){const e=G.get(String(m.id));if(!e||!e.s)return;const s=e.s,{st,keys}=replay(s.ucis),mv=C.fromUci(st,String(m.uci));
    if(!mv)return E('rejected',{id:s.id,msg:'Illegal move.',sans:s.ucis.length});
    const st2=C.apply(st,mv),r=C.status(st2,[...keys,C.key(st2)]);let o;
    try{o=await rpc('play_move',{gid:s.id,uci:C.uci(mv),san:C.san(st,mv),rs:r.over?r.res:null,wy:r.over?r.why:null,p:s.ucis.length,fn:C.toFen(st2)},{tries:6})}
    catch(x){return E('rejected',{id:s.id,msg:'Move not sent. Connection lost — resyncing.',sans:s.ucis.length,net:1})}
    if(o.error)return E('rejected',{id:s.id,msg:o.error,sans:s.ucis.length});pub(s.id,o)},
  resign:m=>act(String(m.id),'resign'),abort:m=>act(String(m.id),'abort'),rematch:m=>act(String(m.id),'rematch'),
  draw:m=>act(String(m.id),'draw_'+m.a),takeback:m=>act(String(m.id),'tb_'+m.a),
  async chat(m){const t=String(m.text||'').replace(/[\u0000-\u001f\u007f<>]/g,'').trim().slice(0,200),n=Date.now();
    if(!t||n-lastChat<700||!G.has(String(m.id)))return;lastChat=n;const o=await rpc('game_chat',{gid:String(m.id),txt:t},{tries:2});if(o)pub(String(m.id),o)},
  live(){},ping(m){E('pong',{ts:m.ts,now:Date.now()})}
};
// heartbeat + safety net: players ping every 3 s (keeps them "online" and lets the server settle timeouts);
// spectators and finished games are re-read less often (missed broadcasts, rematch offers)
const tick=f=>{try{const w=new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),500)'],{type:'text/javascript'})));w.onmessage=f;return}catch{}setInterval(f,500)};
// (timers in hidden tabs get slowed to once a minute; a worker keeps the heartbeat honest)
tick(()=>{if(!ME)return;const now=Date.now();
  for(const[id,e]of G){const s=e.s;if(e.busy)continue;
    const player=s&&s.color&&s.status==='playing',every=player?PING:s&&s.status==='ended'?(now-s._at<180000?5000:0):s&&s.status==='waiting'?4000:5000;
    if(!every||now-e.pingAt<every)continue;e.pingAt=now;e.busy=true;
    rpc(player?'game_ping':'get_game',{gid:id}).then(handle).catch(()=>{}).finally(()=>{e.busy=false})}});
tick(()=>{ // flag-fall, no-first-move and opponent-left claims: the server checks each against its own clock
  const now=Date.now();
  for(const[id,e]of G){const s=e.s;if(!s||s.status!=='playing'||!s.color||now-(e.claimAt||0)<2500)continue;
    const n=s.ucis.length,gone=now-s._at,o=s[s.color==='w'?'b':'w'];let due=false;
    if(n<2)due=gone>=(s.abortIn||0)+300;else if(s.clock[s.turn]-gone<=0)due=true;
    if(!due&&o&&!o.online&&(o.gone||0)+gone>=GRACE)due=true;
    if(due){e.claimAt=now;act(id,'claim').catch(()=>{})}}
});
const wake=()=>{if(!ME)return;for(const[id,e]of G){e.pingAt=0}resync()};
document.addEventListener('visibilitychange',()=>{if(!document.hidden)wake()});
addEventListener('online',()=>{setConn(true);wake()});addEventListener('offline',()=>{failN=9;setConn(false)});
addEventListener('pagehide',bye);addEventListener('pageshow',e=>{if(e.persisted)wake()});

function loginScreen(msg){
  const d=document.createElement('div');d.className='gate';
  d.innerHTML=`<div class="gate-in"><div class="gate-mark">T</div><h1>Tempo</h1><p>Chess without the clutter. Sign in once and your games and rating follow you to any device.</p>
  <button id="gl" class="pri lg"><svg viewBox="0 0 24 24" width="18" height="18"><path fill="#fff" d="M21.6 12.2c0-.7-.1-1.4-.2-2H12v3.8h5.4a4.6 4.6 0 0 1-2 3v2.5h3.2c1.9-1.7 3-4.3 3-7.3z"/><path fill="#fff" opacity=".85" d="M12 22c2.7 0 5-.9 6.6-2.4l-3.2-2.5c-.9.6-2 1-3.4 1-2.6 0-4.8-1.8-5.6-4.1H3.1v2.6A10 10 0 0 0 12 22z"/><path fill="#fff" opacity=".7" d="M6.4 14a6 6 0 0 1 0-3.9V7.5H3.1a10 10 0 0 0 0 9z"/><path fill="#fff" opacity=".55" d="M12 6c1.5 0 2.8.5 3.8 1.5l2.9-2.9A10 10 0 0 0 3.1 7.5L6.4 10C7.2 7.7 9.4 6 12 6z"/></svg>Continue with Google</button>
  ${msg?`<p class="gate-err">${msg}</p>`:''}</div>`;
  document.body.append(d);
  d.querySelector('#gl').onclick=()=>sb.auth.signInWithOAuth({provider:'google',options:{redirectTo:location.origin+location.pathname}});
}
export const net={user:null,token:null,ws:null,open:false,online:0,get connected(){return conn},
  on(t,f){if(!hs.has(t))hs.set(t,new Set());hs.get(t).add(f);return()=>hs.get(t).delete(f)},
  emit(t,d){hs.get(t)&&[...hs.get(t)].forEach(f=>{try{f(d)}catch(e){console.error(e)}})},
  send(o){if(!ME||!o||!H[o.t])return false;Promise.resolve().then(()=>H[o.t](o)).catch(e=>err(e.message||'Something went wrong.'));return true},
  isOnline(name){if(!site)return false;return Object.values(site.presenceState()).some(a=>a[0]&&a[0].name&&a[0].name.toLowerCase()===String(name).toLowerCase())},
  setAuth(){},
  async logout(){try{await sb.auth.signOut()}catch{}location.href='/'},
  async api(path,body){
    const u=new URL(path,'http://x'),p=u.pathname,nf=(m,s=404)=>Object.assign(new Error(m),{status:s});
    if(p==='/api/leaderboard'){const c=CLS.includes(u.searchParams.get('c'))?u.searchParams.get('c'):'blitz';
      return{c,rows:await rpc('leaderboard',{c},{tries:3})||[],note:'Players with 5+ rated games in this category.'}}
    if(p.startsWith('/api/user/')){const nm=decodeURIComponent(p.slice(10)),r=await rpc('user_pub',{nm},{tries:3});if(!r)throw nf('No such player.');return{user:r,online:net.isOnline(nm),recent:[]}}
    if(p==='/api/live'){const rows=await rpc('live_games',{},{tries:2})||[];
      return{games:rows.map(g=>({id:g.id,w:g.w,b:g.b,rw:g.rw,rb:g.rb,tc:g.tc,rated:g.rated,fen:g.fen||C.toFen(replay(g.ucis||[]).st)}))}}
    if(p==='/api/stats'){const s=await rpc('stats',{},{tries:2});return{online:net.online,playing:s.playing,seeking:Object.values(site?site.presenceState():{}).filter(a=>a[0]&&a[0].seek).length,games:s.games,players:s.players}}
    if(p==='/api/explorer')return{moves:[],total:0,source:'The opening explorer is not available in this version.'};
    if(p.startsWith('/api/game/')){const id=p.slice(10);
      try{const l=JSON.parse(localStorage.getItem('tempo.games')||'{}')[id];if(l)return{game:{id},pgn:l.pgn}}catch{}
      const r=await rpc('get_game',{gid:id},{tries:3});if(!r||r.error||!r.w||!r.b)throw nf('Game not found (finished games are kept on the server for a day).');
      const s=deco(r);return{game:{id},pgn:pgnOf(s)}}
    throw nf('not found');
  },
  async init(){
    let session=null;
    for(let i=0;i<3&&!session;i++){try{({data:{session}}=await sb.auth.getSession());break}catch{await sleep(800)}}
    if(!session){loginScreen();return new Promise(()=>{})}
    token=session.access_token;
    sb.auth.onAuthStateChange((ev,ses)=>{token=ses&&ses.access_token;if(ev==='SIGNED_OUT'&&ME)location.href='/'});
    const u=session.user,md=u.user_metadata||{};
    try{ME=await rpc('ensure_profile',{n:(md.full_name||md.name||(u.email||'').split('@')[0]||'Player').split(' ')[0]},{tries:4})}
    catch(e){if(/JWT|token|auth/i.test(e.message)){await sb.auth.signOut().catch(()=>{});loginScreen('Your session expired. Please sign in again.');return new Promise(()=>{})}throw e}
    this.user=ME;this.open=true;
    const join=()=>{site=sb.channel('site',{config:{presence:{key:ME.id}}})
      .on('presence',{event:'sync'},()=>{this.online=Object.keys(site.presenceState()).length;E('online',{n:this.online});match()})
      .on('broadcast',{event:'go'},({payload:p})=>{if(mySeek&&p.to===ME.id){stopSeek();E('matched',{id:p.id})}})
      .subscribe(s=>{if(s==='SUBSCRIBED')site.track(mySeek?{id:ME.id,name:ME.name,seek:mySeek}:{id:ME.id,name:ME.name}).catch(()=>{});
        else if(s==='CHANNEL_ERROR'||s==='TIMED_OUT'){const old=site;setTimeout(()=>{if(site===old){try{sb.removeChannel(old)}catch{}join()}},3000)}})};
    join();
    this.emit('open');this.emit('user',ME);
    rpc('my_game',{},{tries:3}).then(id=>{if(id)setTimeout(()=>E('resume',{id}),200)}).catch(()=>{});
    return ME;
  }};
