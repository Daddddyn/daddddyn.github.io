import {h,icon,toast,tcLabel,copy,fmtClock} from '../ui.js';
import {net} from '../net.js';
import {store} from '../store.js';
import {Board} from '../board.js';
import {play,moveSound} from '../sound.js';
import {playerBar,moveList,material,resultInfo} from '../components.js';
import {go} from '../router.js';
const C=window.Chess,O=window.Openings;

export default function mount(root,{id},ctx){
 let s=null,states=[],view=0,premove=null,recv=0,gone=false,lastTick=0,abortAt=0,pres={w:null,b:null},online=net.connected;const GRACE=33000;const offs=[];
 const on=(t,f)=>offs.push(net.on(t,f));
 const top=playerBar('b'),bot=playerBar('w'),host=h('div'),ml=h('div'),status=h('div'),acts=h('div',{class:'acts'}),chatLog=h('div',{class:'log'}),opening=h('div',{class:'sm mu'});
 const chatIn=h('input',{placeholder:'Say something kind…',maxlength:200,onkeydown:e=>{if(e.key==='Enter'&&chatIn.value.trim()){net.send({t:'chat',id,text:chatIn.value});chatIn.value=''}}});
 const gcol=h('div',{class:'gcol'},top.el,host,bot.el);
 const nav=h('div',{class:'nav'},...[['first',()=>jump(0)],['prev',()=>jump(view-1)],['next',()=>jump(view+1)],['last',()=>jump(1e9)]].map(([i,f])=>h('button',{class:'ghost',onclick:f},icon(i))));
 const panel=h('div',{class:'panel'},h('div',{class:'card'},status),h('div',{class:'card'},opening,ml,h('div',{style:{height:'8px'}}),nav),h('div',{class:'card'},acts),
  h('div',{class:'card'},h('h3',null,'Chat'),h('div',{class:'chat'},chatLog,chatIn)));
 root.append(h('div',{class:'page'},h('div',{class:'gl'},gcol,panel)));
 const list=moveList(ml,i=>jump(i));
 const mycol=()=>s&&s.color,live=()=>view===states.length-1,cur=()=>states[states.length-1];
 const myTurn=()=>s&&s.status==='playing'&&mycol()&&cur().t===mycol()&&live();
 const board=new Board(host,{
  legalFrom:sq=>{if(!myTurn())return[];const st=cur(),seen=new Set(),o=[];for(const m of C.legal(st))if(m.f===sq){const k=m.t;if(!seen.has(k)){seen.add(k);o.push({t:m.t,cap:!!(st.b[m.t]||m.x==='e'),promo:!!m.p})}}return o},
  canSelect:(sq,p)=>!!s&&s.status==='playing'&&live()&&!!mycol()&&C.isW(p)===(mycol()==='w')&&(myTurn()||store.premove),
  free:()=>s&&s.status==='playing'&&live()&&mycol()&&!myTurn()&&store.premove,
  onMove:(f,t,pr)=>{
   if(!myTurn()){premove={f,t,pr};paintMarks();return false}
   const m=C.legal(cur()).find(x=>x.f===f&&x.t===t&&(x.p||'').toLowerCase()===(pr||''));if(!m)return false;
   apply(m);net.send({t:'move',id,uci:C.uci(m)});return true}});
 function rebuild(){states=[C.fromFen(C.START)];s.ucis.forEach(u=>{const m=C.fromUci(states[states.length-1],u);states.push(C.apply(states[states.length-1],m))});view=states.length-1}
 function apply(m){const st=cur(),sn=C.san(st,m),cap=!!(st.b[m.t]||m.x==='e'),n=C.apply(st,m);states.push(n);s.sans.push(sn);s.ucis.push(C.uci(m));s.turn=n.t;
  if(s.sans.length>2){const mover=st.t;s.clock[mover]+=s.tc.inc*1000}recv=Date.now();view=states.length-1;board.update(n,{move:m});moveSound(sn,cap);paintMarks();renderAll()}
 function paintMarks(){const st=states[view],lm=view>0?C.fromUci(states[view-1],s.ucis[view-1]):null;
  board.setMarks({last:lm?[lm.f,lm.t]:null,check:C.inCheck(st)?C.kingSq(st.b,st.t==='w'):-1,pm:premove?[premove.f,premove.t]:null})}
 function jump(i){if(!s)return;i=Math.max(0,Math.min(states.length-1,i));if(i===view)return;const fwd=i>view&&i-view===1,mv=fwd?C.fromUci(states[view],s.ucis[i-1]):null;const far=!fwd&&Math.abs(i-view)>1;view=i;board.update(states[view],{move:mv,instant:far});
  if(mv)moveSound(s.sans[i-1]);paintMarks();renderAll()}
 const clocks=()=>{if(!s)return{w:0,b:0};const c={w:s.clock.w,b:s.clock.b};if(s.status==='playing'&&s.sans.length>=2)c[s.turn]-=Date.now()-recv;return c};
 function renderBars(){const bc=mycol()==='b'?'b':'w',tc=bc==='w'?'b':'w',c=clocks(),m=material(states[view]);board.flip!==(bc==='b')&&board.setFlip(bc==='b');
  const info=col=>{const p=s[col],cp=col==='w'?m.byW:m.byB;return{name:p?p.name:'Waiting…',sub:p?(s.rated||true?(p.guest?'guest · ':'')+(p.r||''):''):'',online:p?p.online:null,caps:cp,adv:col==='w'?Math.max(0,m.diff):Math.max(0,-m.diff),clock:s.tc.base?c[col]:null,active:s.status==='playing'&&s.turn===col&&s.sans.length>=2&&live()}};
  top.el.firstChild.className='av '+tc;top.el.firstChild.textContent=tc==='w'?'W':'B';bot.el.firstChild.className='av '+bc;bot.el.firstChild.textContent=bc==='w'?'W':'B';top.set(info(tc));bot.set(info(bc))}
 function renderStatus(){status.innerHTML='';const me=mycol(),T=s.tc?tcLabel(s.tc):'',tag=h('div',{class:'row wrap sm',style:{marginBottom:'6px'}},h('span',{class:'pill'},T),h('span',{class:'pill '+(s.rated?'b':'')},s.rated?'Rated':'Casual'),h('span',{class:'pill'},s.cls),s.spectators?h('span',{class:'pill'},icon('eye'),s.spectators):null);
  status.append(tag);
  if(s.status==='ended'){const r=resultInfo(s.res,s.why,me);document.title='Game over · Tempo';status.append(h('div',{class:'banner'},h('h2',null,r.title),h('div',{class:'mu'},r.sub[0].toUpperCase()+r.sub.slice(1)),
    s.deltas&&me?h('div',{style:{marginTop:'6px',fontWeight:700}},(s.deltas[me]>=0?'+':'')+s.deltas[me]+' rating'):null))
   }else if(s.status==='playing'){const t=myTurn();document.title=(t?'● Your move':'Tempo')+' · Tempo';
    status.append(h('h2',null,!me?(s.turn==='w'?'White':'Black')+' to move':t?'Your move':'Opponent’s move'));
    const sub=[];if(s.sans.length<2&&me)sub.push(`Game aborts in ${Math.max(0,Math.ceil((abortAt-Date.now())/1000))}s if no one moves`);
    if(!live())sub.push('Reviewing an earlier position');
    if(sub.length)status.append(h('div',{class:'mu sm',id:'subline'},sub.join(' ')));
    const cd=leftIn();if(!online)status.append(h('div',{class:'alert bad'},h('b',null,'You’re offline'),h('span',null,me?'Reconnecting… your opponent can claim the game 30 s after you drop.':'Reconnecting…')));
    else if(cd!=null)status.append(h('div',{class:'alert'},h('b',null,'Opponent disconnected'),h('span',{id:'cdown'},cdText(cd)),h('i',{class:'bar'},h('i',{id:'cbar',style:{width:Math.max(0,cd/30000*100)+'%'}}))));
    const opp2=me==='w'?'b':'w';
    if(s.offer&&s.offer===opp2)status.append(h('div',{class:'row',style:{marginTop:'8px'}},h('b',null,'Draw offered'),h('button',{class:'pri sm',onclick:()=>net.send({t:'draw',id,a:'accept'})},'Accept'),h('button',{class:'sm',onclick:()=>net.send({t:'draw',id,a:'decline'})},'Decline')));
    if(s.tb&&s.tb===opp2)status.append(h('div',{class:'row',style:{marginTop:'8px'}},h('b',null,'Takeback requested'),h('button',{class:'pri sm',onclick:()=>net.send({t:'takeback',id,a:'accept'})},'Allow'),h('button',{class:'sm',onclick:()=>net.send({t:'takeback',id,a:'decline'})},'No')))}
 }
 /* reconnect window: ms the opponent has left to come back, or null if they're here */
 function leftIn(){const me=mycol();if(!s||!me||s.status!=='playing')return null;const p=pres[me==='w'?'b':'w'];if(!p||p.online)return null;return Math.max(0,GRACE-(p.gone+Date.now()-p.at))}
 const cdText=ms=>ms>0?`${Math.ceil(ms/1000)} s to reconnect, then the game is yours${s.sans.length<2?' (aborted, no moves yet)':''}.`:'Settling the game…';
 let confirmR=0;
 function renderActs(){acts.innerHTML='';const me=mycol();
  const b=(ic,label,fn,o={})=>acts.append(h('button',{class:o.cls||'ghost',disabled:o.dis,title:label,onclick:fn},icon(ic),h('span',null,label)));
  b('flip','Flip',()=>{board.setFlip(!board.flip)});
  if(s.status==='playing'&&me){const early=s.sans.length<2;
   b('half','Draw',()=>{net.send({t:'draw',id,a:'offer'});toast('Draw offered')},{dis:early||s.offer===me});
   b('undo','Takeback',()=>{net.send({t:'takeback',id,a:'offer'});toast('Takeback requested')},{dis:s.rated||!s.sans.length||s.tb===me});
   b('flag',early?'Abort':(confirmR>Date.now()?'Sure?':'Resign'),()=>{if(early)return net.send({t:'abort',id});if(confirmR>Date.now()||!store.confirmResign){net.send({t:'resign',id});confirmR=0}else{confirmR=Date.now()+3000;renderActs();setTimeout(renderActs,3100)}},{cls:'danger ghost'})}
  else if(s.status==='ended'&&me){b('loop',s.rematch?'Rematch ✓':'Rematch',()=>net.send({t:'rematch',id}),{cls:'pri',dis:false});
   b('play','New game',()=>{net.send({t:'seek',base:s.tc.base,inc:s.tc.inc,rated:s.rated});toast('Looking for an opponent…','Cancel',()=>net.send({t:'unseek'}),20000)});
   b('analysis','Analyse',()=>go('/analysis/'+id));b('copy','Share link',()=>copy(location.origin+'/g/'+id))}
  else{b('copy','Share link',()=>copy(location.origin+'/g/'+id));if(s.status==='ended')b('analysis','Analyse',()=>go('/analysis/'+id))}}
 function renderAll(){if(!s)return;renderBars();renderStatus();renderActs();list.render(s.sans,view);const nm=O.nameFor(s.sans.slice(0,view));opening.textContent=nm||'';opening.style.display=nm?'':'none'}
 function renderChat(){chatLog.innerHTML='';(s.chat||[]).forEach(addChat);}
 function addChat(l){chatLog.append(h('div',null,h('b',{class:l.c},l.n+': '),l.text));chatLog.scrollTop=1e9}
 /* ---------- events */
 const joinNow=()=>net.send({t:'join',id});
 on('open',joinNow);if(net.open)joinNow();
 on('waiting',m=>{if(m.id!==id)return;showWaiting(m)});
 function showWaiting(m){panel.style.display='none';gcol.style.display='none';const link=location.origin+'/g/'+id;
  const w=h('div',{class:'page',style:{maxWidth:'520px'}},h('div',{class:'card seek'},h('div',{class:'m'},h('span',{html:'<svg viewBox="0 0 32 32" width="60" height="60"><path d="M9 28 13.6 5h4.8L23 28Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><g class="pend"><path d="M16 24 21 6" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><circle cx="19.6" cy="11.2" r="2.4" fill="#e9a23b"/></g></svg>'})),
   h('h2',null,'Waiting for your opponent'),h('div',{class:'mu'},`${tcLabel(m.tc)} · ${m.rated?'rated':'casual'} · send them this link`),
   h('input',{value:link,readonly:true,style:{width:'100%',textAlign:'center'},onfocus:e=>e.target.select()}),h('div',{class:'row'},h('button',{class:'pri',onclick:()=>copy(link)},icon('copy'),'Copy link'),h('button',{onclick:()=>{net.send({t:'leave',id});go('/')}},'Cancel'))));
  root.append(w);ctx.waitEl=w}
 on('game',m=>{if(m.id!==id)return;const first=!s;s=m;recv=Date.now();const pp=c=>m[c]?{online:!!m[c].online,gone:m[c].gone||0,at:m._at||recv}:null;pres={w:pp('w'),b:pp('b')};abortAt=recv+(m.abortIn||0);if(ctx.waitEl){ctx.waitEl.remove();ctx.waitEl=null;panel.style.display='';gcol.style.display=''}
  rebuild();board.update(states[view],{instant:true});board.setFlip(mycol()==='b');if(first&&s.status==='playing'&&mycol())play('start');paintMarks();renderChat();renderAll();flushPremove()});
 on('move',m=>{if(!s||m.id!==id)return;if(m.ply<=s.sans.length){s.clock=m.clock;recv=Date.now();s.turn=m.turn;renderAll();return}
  const mv=C.fromUci(cur(),m.uci);if(!mv){joinNow();return}apply(mv);s.clock=m.clock;recv=Date.now();flushPremove()});
 function flushPremove(){if(!premove||!myTurn())return;const p=premove;premove=null;const m=C.legal(cur()).find(x=>x.f===p.f&&x.t===p.t&&(x.p||'').toLowerCase()===(p.pr||''));if(m){apply(m);net.send({t:'move',id,uci:C.uci(m)})}else paintMarks()}
 on('end',m=>{if(!s||m.id!==id)return;s.status='ended';s.res=m.res;s.why=m.why;s.deltas=m.deltas;s.clock=m.clock;if(m.ratings){s.w.r=m.ratings.w;s.b.r=m.ratings.b}premove=null;paintMarks();renderAll();
  const me=mycol(),r=resultInfo(m.res,m.why,me);play(r.k==='w'?'win':r.k==='l'?'lose':'draw')});
 on('offer',m=>{if(!s||m.id!==id)return;if(m.declined){s.offer=null;s.tb=null;toast('Offer declined');}else if(m.kind==='draw')s.offer=m.from;else s.tb=m.from;if(m.from&&m.from!==mycol())play('notify');renderAll()});
 on('chat',m=>{if(m.id!==id)return;(s.chat=s.chat||[]).push(m);addChat(m);if(m.n!==net.user.name)play('notify')});
 on('presence',m=>{if(!s||m.id!==id)return;const me=mycol(),oc=me==='w'?'b':'w',was=pres[oc]&&pres[oc].online;pres={w:m.w,b:m.b};
  if(m.w&&s.w)s.w.online=m.w.online;if(m.b&&s.b)s.b.online=m.b.online;
  if(me&&s.status==='playing'&&pres[oc]){if(was===true&&!pres[oc].online){play('notify');toast('Opponent disconnected — 30 s to come back')}else if(was===false&&pres[oc].online)toast('Opponent reconnected')}
  renderBars();renderStatus()});
 on('clock',m=>{if(!s||m.id!==id||m.ply!==s.sans.length||s.status!=='playing')return;s.clock=m.clock;recv=Date.now()});
 on('conn',m=>{online=m.ok;if(m.ok)joinNow();if(s)renderStatus()});
 on('spectators',m=>{if(!s||m.id!==id)return;s.spectators=m.n;renderStatus()});
 on('rematch_offer',m=>{if(m.id!==id)return;if(m.from===mycol()){s.rematch='me';renderActs()}else{play('notify');toast('Opponent wants a rematch','Accept',()=>net.send({t:'rematch',id}),15000)}});
 on('rematch',m=>{if(m.id===id)go('/g/'+m.to,true)});
 on('rejected',m=>{if(m.id===id){play('error');toast(m.msg);premove=null;joinNow()}});
 on('error',m=>{if(m.fatal&&m.id===id)gone404()});
 async function gone404(){try{await net.api('/api/game/'+id);go('/analysis/'+id,true)}catch{root.innerHTML='';root.append(h('div',{class:'page'},h('div',{class:'card empty'},h('h2',null,'Game not found'),h('p',null,'It may have expired before anyone joined, or the link is wrong.'),h('button',{class:'pri',onclick:()=>go('/')},'Back to lobby'))))}}
 const unload=e=>{if(s&&s.status==='playing'&&mycol()&&s.sans.length>=2){e.preventDefault();e.returnValue=''}};addEventListener('beforeunload',unload);
 const kd=e=>{if(/INPUT|TEXTAREA/.test(e.target.tagName))return;if(e.key==='ArrowLeft')jump(view-1);else if(e.key==='ArrowRight')jump(view+1);else if(e.key==='ArrowUp')jump(0);else if(e.key==='ArrowDown')jump(1e9);else if(e.key==='f')board.setFlip(!board.flip)};addEventListener('keydown',kd);
 const iv=setInterval(()=>{if(!s)return;const c=clocks(),me=mycol();if(s.tc.base){top.clock.textContent=fmtClock(c[mycol()==='b'?'w':'b']);bot.clock.textContent=fmtClock(c[mycol()==='b'?'b':'w']);
  if(s.status==='playing'&&me&&s.turn===me&&s.sans.length>=2&&c[me]<10000&&c[me]>0){const sec=Math.ceil(c[me]/1000);if(sec!==lastTick){lastTick=sec;play('tick')}}}
  const cd=leftIn(),ce=document.getElementById('cdown');if(ce&&cd!=null){ce.textContent=cdText(cd);const cb=document.getElementById('cbar');if(cb)cb.style.width=Math.max(0,cd/30000*100)+'%'}
  if((cd!=null)!==!!ce&&online)renderStatus();
  const sl=document.getElementById('subline');if(sl&&s.sans.length<2)sl.textContent=`Game aborts in ${Math.max(0,Math.ceil((abortAt-Date.now())/1000))}s if no one moves`},100);
 return()=>{gone=true;clearInterval(iv);removeEventListener('keydown',kd);removeEventListener('beforeunload',unload);
  if(s&&s.status==='playing'&&mycol())toast('You left a live game. Come back within 30 s or it counts as a loss.','Return',()=>go('/g/'+id),12000);offs.forEach(f=>f());net.send({t:'leave',id});board.destroy();document.title='Tempo — free chess'};
}
