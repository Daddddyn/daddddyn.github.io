import {h,icon,toast,fmtClock,copy} from '../ui.js';
import {store,set} from '../store.js';
import {Board} from '../board.js';
import {Engine,fmtEval,lineCp} from '../engine.js';
import {play,moveSound} from '../sound.js';
import {playerBar,moveList,material,resultInfo,evalBar} from '../components.js';
import {go} from '../router.js';
const C=window.Chess,O=window.Openings;
export const LEVELS=[null,
 {n:'Beginner',skill:0,depth:1,ms:60},{n:'Casual',elo:1320,ms:150},{n:'Club',elo:1500,ms:250},{n:'Strong club',elo:1700,ms:400},
 {n:'Expert',elo:1950,ms:600},{n:'Master',elo:2300,ms:900},{n:'Grandmaster',elo:2700,ms:1300},{n:'Maximum',ms:1800}];
const TCS=[['none','No clock'],['60+0','1+0'],['180+2','3+2'],['300+0','5+0'],['600+0','10+0'],['900+10','15+10']];
export default function mount(root){
 let cfg={lvl:+(localStorage.getItem('tempo.lvl')||3),col:'w',tc:'none',hints:true,bar:false},eng=null,G=null,dead=false,iv=null;const kd=e=>keys(e);
 const wrap=h('div',{class:'page'});root.append(wrap);
 const E=()=>eng||(eng=new Engine());
 function setup(){wrap.innerHTML='';G=null;const rec=store.cpuHist[cfg.lvl]||{w:0,l:0,d:0};
  const lv=h('input',{type:'range',min:1,max:8,value:cfg.lvl,style:{width:'100%'},oninput:e=>{cfg.lvl=+e.target.value;localStorage.setItem('tempo.lvl',cfg.lvl);nm.textContent=LEVELS[cfg.lvl].n;note.textContent=desc();rc.textContent=r()}}),
   nm=h('b',null,LEVELS[cfg.lvl].n),desc=()=>{const L=LEVELS[cfg.lvl];return L.elo?`Stockfish 19 limited to ≈${L.elo} Elo (engine scale, not Lichess/FIDE).`:L.skill===0?'Stockfish at minimum skill and one-ply depth. Makes real mistakes.':'Stockfish at full strength. You will lose.'},note=h('div',{class:'sm mu'},desc()),
   r=()=>{const x=store.cpuHist[cfg.lvl]||{w:0,l:0,d:0};return`Your record on this device: ${x.w}W ${x.d}D ${x.l}L`},rc=h('div',{class:'sm mu'},r());
  const seg=(opts,key)=>h('div',{class:'seg'},opts.map(([v,l])=>h('button',{class:cfg[key]===v?'on':'',onclick:e=>{cfg[key]=v;[...e.target.parentNode.children].forEach(b=>b.classList.toggle('on',b===e.target))}},l)));
  wrap.append(h('div',{style:{maxWidth:'560px',margin:'0 auto'}},h('h1',{style:{marginBottom:'6px'}},'Play the computer'),h('div',{class:'mu',style:{marginBottom:'18px'}},'Stockfish 19 runs in your browser. Nothing is sent anywhere.'),
   h('div',{class:'card'},h('div',{class:'field'},h('label',null,'Strength'),h('div',{class:'row'},lv),h('div',null,nm),note,rc),
    h('div',{class:'field'},h('label',null,'You play'),seg([['w','White'],['b','Black'],['r','Random']],'col')),
    h('div',{class:'field'},h('label',null,'Clock'),h('div',{class:'seg',style:{gridAutoFlow:'row',gridTemplateColumns:'repeat(3,1fr)'}},TCS.map(([v,l])=>h('button',{class:cfg.tc===v?'on':'',onclick:e=>{cfg.tc=v;[...e.target.parentNode.children].forEach(b=>b.classList.toggle('on',b===e.target))}},l)))),
    h('div',{class:'field'},h('label',null,'Assistance'),seg([[true,'Hints allowed'],[false,'No hints']],'hints'),),
    h('button',{class:'pri',style:{width:'100%',marginTop:'6px'},onclick:start},'Start game'))))}
 function start(){const col=cfg.col==='r'?(Math.random()<.5?'w':'b'):cfg.col,[b,i]=cfg.tc==='none'?[0,0]:cfg.tc.split('+').map(Number);E();
  G={me:col,L:LEVELS[cfg.lvl],lvl:cfg.lvl,tc:b?{base:b,inc:i}:null,states:[C.fromFen(C.START)],sans:[],ucis:[],keys:[C.key(C.fromFen(C.START))],clock:{w:b*1000,b:b*1000},t0:Date.now(),view:0,over:null,thinking:false,hints:cfg.hints,evals:[],premove:null};
  game();play('start');think()}
 let board,top,bot,ml,status,acts,bar,list,opening,host,tickLast=0;
 function game(){wrap.innerHTML='';top=playerBar('b');bot=playerBar('w');host=h('div');ml=h('div');status=h('div');acts=h('div',{class:'acts'});opening=h('div',{class:'sm mu'});bar=evalBar();
  const nav=h('div',{class:'nav'},...[['first',()=>jump(0)],['prev',()=>jump(G.view-1)],['next',()=>jump(G.view+1)],['last',()=>jump(1e9)]].map(([i,f])=>h('button',{class:'ghost',onclick:f},icon(i))));
  const gcol=h('div',{class:'gcol'},top.el,h('div',{class:'bw2'},bar.el,host),bot.el);bar.el.style.display=cfg.bar?'':'none';
  wrap.append(h('div',{class:'gl'},gcol,h('div',{class:'panel'},h('div',{class:'card'},status),h('div',{class:'card'},opening,ml,h('div',{style:{height:'8px'}}),nav),h('div',{class:'card'},acts))));
  list=moveList(ml,i=>jump(i));
  board=new Board(host,{flip:G.me==='b',
   legalFrom:sq=>{if(!myTurn())return[];const st=cur(),seen=new Set(),o=[];for(const m of C.legal(st))if(m.f===sq&&!seen.has(m.t)){seen.add(m.t);o.push({t:m.t,cap:!!(st.b[m.t]||m.x==='e'),promo:!!m.p})}return o},
   canSelect:(sq,p)=>!G.over&&live()&&C.isW(p)===(G.me==='w')&&(myTurn()||store.premove),free:()=>!G.over&&live()&&!myTurn()&&store.premove,
   onMove:(f,t,pr)=>{if(!myTurn()){G.premove={f,t,pr};marks();return false}const m=C.legal(cur()).find(x=>x.f===f&&x.t===t&&(x.p||'').toLowerCase()===(pr||''));if(!m)return false;doMove(m);return true}});
  board.update(cur(),{instant:true});marks();render();if(cfg.bar)evalNow()}
 const cur=()=>G.states[G.states.length-1],live=()=>G.view===G.states.length-1,myTurn=()=>G&&!G.over&&!G.thinking&&cur().t===G.me&&live();
 function marks(){const st=G.states[G.view],lm=G.view>0?C.fromUci(G.states[G.view-1],G.ucis[G.view-1]):null;board.setMarks({last:lm?[lm.f,lm.t]:null,check:C.inCheck(st)?C.kingSq(st.b,st.t==='w'):-1,pm:G.premove?[G.premove.f,G.premove.t]:null,hint:G.hint})}
 function jump(i){i=Math.max(0,Math.min(G.states.length-1,i));if(i===G.view)return;const fwd=i-G.view===1,mv=fwd?C.fromUci(G.states[G.view],G.ucis[i-1]):null;G.view=i;board.update(G.states[i],{move:mv,instant:Math.abs(i-G.view)>1});if(mv)moveSound(G.sans[i-1]);G.hint=null;marks();render()}
 function doMove(m){const st=cur(),sn=C.san(st,m),cap=!!(st.b[m.t]||m.x==='e'),n=C.apply(st,m),mover=st.t;
  if(G.tc&&G.sans.length>=2)G.clock[mover]+=G.tc.inc*1000;G.states.push(n);G.sans.push(sn);G.ucis.push(C.uci(m));G.keys.push(C.key(n));G.view=G.states.length-1;G.t0=Date.now();G.hint=null;
  board.update(n,{move:m});moveSound(sn,cap);marks();const s=C.status(n,G.keys);if(s.over)return finish(s.res,s.why);render();think()}
 async function think(){if(G.over||cur().t===G.me){if(!G.over&&cfg.bar)evalNow();flush();return}G.thinking=true;render();const g=G,L=G.L,t0=Date.now();
  let r;try{r=await E().search(C.toFen(cur()),{depth:L.depth,movetime:L.ms,elo:L.elo,skill:L.skill,multipv:1})}catch(e){console.error(e)}
  const wait=Math.max(0,350-(Date.now()-t0));await new Promise(x=>setTimeout(x,wait));if(dead||G!==g||g.over)return;g.thinking=false;
  if(r&&r.best&&r.best!=='(none)'){g.lastEngineEval=r.lines[0];const m=C.fromUci(cur(),r.best);if(m){doMove(m);flush();return}}g.thinking=false;render()}
 function flush(){if(!G.premove||!myTurn())return;const p=G.premove;G.premove=null;const m=C.legal(cur()).find(x=>x.f===p.f&&x.t===p.t&&(x.p||'').toLowerCase()===(p.pr||''));if(m)doMove(m);else marks()}
 async function evalNow(){const g=G,fen=C.toFen(cur());try{const r=await E().search(fen,{depth:12,multipv:1});if(G!==g||dead||!r.lines[0])return;const l=r.lines[0];bar.set(l.cp||0,l.mate,G.me==='b')}catch{}}
 function finish(res,why,flag){if(G.over)return;G.over={res,why};const r=resultInfo(res,why,G.me);
  const h2=store.cpuHist;const x=h2[G.lvl]||{w:0,l:0,d:0};if(r.k==='w')x.w++;else if(r.k==='l')x.l++;else if(r.k==='d')x.d++;if(r.k!=='x'){set('cpuHist',{...h2,[G.lvl]:x})}
  play(r.k==='w'?'win':r.k==='l'?'lose':'draw');board.setMarks({...board.marks,pm:null});E().stop();render()}
 function render(){const me=G.me,op=me==='w'?'b':'w',st=G.states[G.view],m=material(st),c=clocks(),T=G.tc;
  const info=col=>({name:col===me?'You':'Stockfish',sub:col===me?'':G.L.n+(G.L.elo?' · ≈'+G.L.elo:''),caps:col==='w'?m.byW:m.byB,adv:col==='w'?Math.max(0,m.diff):Math.max(0,-m.diff),clock:T?c[col]:null,active:!G.over&&cur().t===col&&G.sans.length>=2&&live()});
  board.flip!==(me==='b')&&board.setFlip(me==='b');top.el.firstChild.className='av '+op;top.el.firstChild.textContent=op.toUpperCase();bot.el.firstChild.className='av '+me;bot.el.firstChild.textContent=me.toUpperCase();top.set(info(op));bot.set(info(me));
  status.innerHTML='';if(G.over){const r=resultInfo(G.over.res,G.over.why,me);status.append(h('div',{class:'banner'},h('h2',null,r.title),h('div',{class:'mu'},r.sub[0].toUpperCase()+r.sub.slice(1))))}
  else{status.append(h('h2',null,G.thinking?'Stockfish is thinking…':cur().t===me?'Your move':'…'));const cl=C.status(cur(),G.keys).claim;if(cl)status.append(h('div',{class:'row',style:{marginTop:'8px'}},h('span',{class:'sm'},'Draw available: '+cl),h('button',{class:'sm',onclick:()=>finish('1/2-1/2',cl)},'Claim')))}
  const nm=O.nameFor(G.sans.slice(0,G.view));opening.textContent=nm||'';opening.style.display=nm?'':'none';list.render(G.sans,G.view);acts.innerHTML='';
  const b=(ic,l,fn,o={})=>acts.append(h('button',{class:o.cls||'ghost',disabled:o.dis,title:l,onclick:fn},icon(ic),h('span',null,l)));
  b('flip','Flip',()=>board.setFlip(!board.flip));
  if(!G.over){b('bulb','Hint',hint,{dis:!G.hints||!myTurn()});b('undo','Takeback',takeback,{dis:G.sans.length<(me==='w'?1:2)||G.thinking});b('half','Draw',drawOffer,{dis:G.sans.length<10});
   b('flag','Resign',()=>finish(me==='w'?'0-1':'1-0','resignation'),{cls:'ghost danger'});acts.append(h('button',{class:'ghost',onclick:()=>{cfg.bar=!cfg.bar;bar.el.style.display=cfg.bar?'':'none';if(cfg.bar)evalNow()}},icon('analysis'),h('span',null,cfg.bar?'Hide eval':'Eval bar')))}
  else{b('loop','Rematch',()=>{cfg.col=G.me==='w'?'b':'w';start()},{cls:'pri'});b('plus','New setup',setup);b('analysis','Analyse',analyse);b('copy','PGN',()=>copy(pgn()))}}
 const clocks=()=>{const c={w:G.clock.w,b:G.clock.b};if(G.tc&&!G.over&&G.sans.length>=2)c[cur().t]-=Date.now()-G.t0;return c};
 const pgn=()=>{const d=new Date();return C.makePgn({Event:'Casual game vs Stockfish ('+G.L.n+')',Site:'Tempo',Date:d.getFullYear()+'.'+String(d.getMonth()+1).padStart(2,'0')+'.'+String(d.getDate()).padStart(2,'0'),White:G.me==='w'?'You':'Stockfish',Black:G.me==='w'?'Stockfish':'You',Result:G.over?G.over.res:'*'},G.sans,G.over?G.over.res:'*')};
 function analyse(){try{sessionStorage.setItem('tempo.import',pgn())}catch{}go('/analysis')}
 async function hint(){toast('Thinking…',null,null,1200);const g=G;const r=await E().search(C.toFen(cur()),{depth:15,multipv:1});if(G!==g||!r.best)return;const m=C.fromUci(cur(),r.best);if(m){g.hint=[m.f,m.t];board.setAuto([{a:m.f,b:m.t,c:'s'}]);marks();setTimeout(()=>board.setAuto([]),4000)}}
 function takeback(){if(G.thinking)return;let n=cur().t===G.me?2:1;n=Math.min(n,G.sans.length);for(let i=0;i<n;i++){G.states.pop();G.sans.pop();G.ucis.pop();G.keys.pop()}G.view=G.states.length-1;G.t0=Date.now();G.premove=null;G.hint=null;board.update(cur());marks();render();if(cur().t!==G.me)think()}
 async function drawOffer(){toast('Stockfish is considering…',null,null,1500);const r=await E().search(C.toFen(cur()),{depth:14,multipv:1});if(!r.lines[0]||G.over)return;const cp=lineCp(r.lines[0])*(cur().t==='w'?1:-1),mine=cp*(G.me==='w'?1:-1);
  // engine's view of its own side: accept if it is not better by more than 0.3 pawns
  if(-mine<=30)finish('1/2-1/2','draw agreed');else toast('Stockfish declines the draw.')}
 const keys=e=>{if(!G||!board||/INPUT/.test(e.target.tagName))return;if(e.key==='ArrowLeft')jump(G.view-1);else if(e.key==='ArrowRight')jump(G.view+1);else if(e.key==='f')board.setFlip(!board.flip)};addEventListener('keydown',kd);
 iv=setInterval(()=>{if(!G||!board||!G.tc||G.over)return;const c=clocks(),t=cur().t;if(G.sans.length>=2)render0(c);if(c[t]<=0){const w=t==='w'?'b':'w';G.clock[t]=0;finish(C.hasMaterial(cur(),w==='w')?(w==='w'?'1-0':'0-1'):'1/2-1/2',C.hasMaterial(cur(),w==='w')?(t==='w'?'White':'Black')+' ran out of time':'timeout vs insufficient material')}
  if(t===G.me&&c[t]<10000&&c[t]>0){const s=Math.ceil(c[t]/1000);if(s!==tickLast){tickLast=s;play('tick')}}},100);
 function render0(c){const me=G.me,op=me==='w'?'b':'w';top.clock.textContent=fmtClock(c[op]);bot.clock.textContent=fmtClock(c[me]);const t=cur().t;top.clock.classList.toggle('on',t===op);bot.clock.classList.toggle('on',t===me);top.clock.classList.toggle('low',t===op&&c[op]<10000);bot.clock.classList.toggle('low',t===me&&c[me]<10000)}
 setup();
 return()=>{dead=true;clearInterval(iv);removeEventListener('keydown',kd);if(eng)eng.destroy();board&&board.destroy()};
}
