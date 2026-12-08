import {h,icon,toast,copy,dl,modal} from '../ui.js';
import {net} from '../net.js';
import {store} from '../store.js';
import {Board} from '../board.js';
import {Engine,winPct,lineCp,fmtEval} from '../engine.js';
import {moveSound} from '../sound.js';
import {evalBar,evalSan} from '../components.js';
import {go} from '../router.js';
const C=window.Chess,O=window.Openings;
const CL={best:['best','!!','Best move'],exc:['exc','!','Excellent'],good:['good','','Good'],inacc:['inacc','?!','Inaccuracy'],mist:['mist','?','Mistake'],blun:['blun','??','Blunder']};
export default async function mount(root,{gid}){
 let eng=null,rev=null,dead=false,root0,cur,tags={},flipped=false,live=true,reviewing=false,xTimer=0,seqA=0;const offs=[];
 const E=()=>eng||(eng=new Engine());
 const mkNode=(st,parent,m,san)=>({st,parent,children:[],uci:m?C.uci(m):null,m,san,ply:parent?parent.ply+1:0});
 function fresh(fen){root0=mkNode(C.fromFen(fen||C.START),null);cur=root0;tags={}}
 function addMove(node,m){const u=C.uci(m);let c=node.children.find(x=>x.uci===u);if(!c){c=mkNode(C.apply(node.st,m),node,m,C.san(node.st,m));node.children.push(c)}return c}
 function loadPgn(text){const g=C.parsePgn(text);fresh(g.start);tags=g.tags;let n=root0;for(const x of g.moves)n=addMove(n,x.m);cur=root0;toast(`Loaded ${g.moves.length} moves`)}
 const main=()=>{const a=[root0];let n=root0;while(n.children[0]){n=n.children[0];a.push(n)}return a};
 fresh();
 if(gid){try{const j=await net.api('/api/game/'+gid);loadPgn(j.pgn)}catch(e){toast(e.message)}}
 else{const p=sessionStorage.getItem('tempo.import');if(p){sessionStorage.removeItem('tempo.import');try{loadPgn(p)}catch(e){toast(e.message)}}}
 const mlEl=h('div',{class:'ml2'}),linesEl=h('div'),openEl=h('div',{style:{fontWeight:750}}),hdr=h('div',{class:'mu sm'}),xp=h('div'),graphHost=h('div'),sumEl=h('div'),host=h('div'),bar=evalBar(),progress=h('div',{class:'pb',style:{display:'none'}},h('i'));
 const engToggle=h('button',{class:'sm',onclick:()=>{live=!live;engToggle.classList.toggle('pri',live);engToggle.textContent=live?'Engine on':'Engine off';analyseNow()}},'Engine on');engToggle.classList.add('pri');
 const nav=h('div',{class:'nav'},...[['first',()=>to(root0)],['prev',()=>cur.parent&&to(cur.parent)],['next',()=>cur.children[0]&&to(cur.children[0])],['last',()=>to(main().at(-1))]].map(([i,f])=>h('button',{class:'ghost',onclick:f},icon(i))));
 root.append(h('div',{class:'page'},h('div',{class:'gl'},h('div',{class:'gcol'},hdr,h('div',{class:'bw2'},bar.el,host)),
  h('div',{class:'panel'},h('div',{class:'card'},h('div',{class:'row',style:{marginBottom:'8px'}},openEl,engToggle),linesEl),
   h('div',{class:'card'},mlEl,h('div',{style:{height:'8px'}}),nav,h('div',{class:'row wrap',style:{marginTop:'10px'}},h('button',{class:'sm',onclick:()=>board.setFlip(flipped=!flipped)},icon('flip'),'Flip'),h('button',{class:'sm',onclick:importModal},icon('plus'),'Load PGN / FEN'),h('button',{class:'sm',onclick:()=>copy(pgnOut())},icon('copy'),'PGN'),h('button',{class:'sm',onclick:()=>copy(C.toFen(cur.st))},'FEN'),h('button',{class:'sm',onclick:()=>dl('tempo-game.pgn',pgnOut())},'Download'))),
   h('div',{class:'card'},h('div',{class:'row'},h('h3',null,'Game review'),h('button',{class:'sm right',id:'rvb',onclick:review},'Run full review')),progress,graphHost,sumEl),
   h('div',{class:'card'},h('h3',null,'Played on this server'),xp)))));
 const board=new Board(host,{
  legalFrom:sq=>{const seen=new Set(),o=[];for(const m of C.legal(cur.st))if(m.f===sq&&!seen.has(m.t)){seen.add(m.t);o.push({t:m.t,cap:!!(cur.st.b[m.t]||m.x==='e'),promo:!!m.p})}return o},
  canSelect:(sq,p)=>C.isW(p)===(cur.st.t==='w'),
  onMove:(f,t,pr)=>{const m=C.legal(cur.st).find(x=>x.f===f&&x.t===t&&(x.p||'').toLowerCase()===(pr||''));if(!m)return false;const n=addMove(cur,m);to(n,m);return true}});
 function to(n,m,silent){if(!n)return;const wasChild=m||(n.parent===cur&&n.m);cur=n;board.update(cur.st,{move:wasChild?cur.m:null,instant:!wasChild&&!(cur.parent&&cur.parent===undefined)&&false});if(!silent&&cur.san)moveSound(cur.san);marks();drawML();analyseNow();explore();drawGraph()}
 function marks(){const lm=cur.m;board.setMarks({last:lm?[lm.f,lm.t]:null,check:C.inCheck(cur.st)?C.kingSq(cur.st.b,cur.st.t==='w'):-1})}
 /* move list */
 function badge(n){return n.cls?h('em',{class:'cl '+CL[n.cls][0],title:CL[n.cls][2]},CL[n.cls][1]||'·'):null}
 function span(n){return h('span',{class:'m'+(n===cur?' on':''),onclick:()=>to(n,null,true)},n.san,badge(n))}
 function chain(node,c,force){let n=node,first=true;while(n){if(n.ply%2===1)c.append(h('span',{class:'nn'},Math.ceil(n.ply/2)+'.'));else if(first||force)c.append(h('span',{class:'nn'},n.ply/2+'…'));
   c.append(span(n));first=false;force=false;const sibs=n.parent.children;if(n===sibs[0]&&sibs.length>1){for(let i=1;i<sibs.length;i++){const v=h('div',{class:'var'});v.append('(');chain(sibs[i],v,true);v.append(')');c.append(v)}force=true}n=n.children[0]}}
 function drawML(){mlEl.innerHTML='';if(root0.children[0])chain(root0.children[0],mlEl,false);else mlEl.append(h('div',{class:'mu'},'Make moves on the board, or load a game.'));
  const on=mlEl.querySelector('.on');if(on)on.scrollIntoView({block:'nearest'});
  const path=[];for(let n=cur;n&&n.san;n=n.parent)path.unshift(n.san);const nm=O.nameFor(path);openEl.textContent=nm||(path.length?'':'Starting position');
  hdr.textContent=tags.White?`${tags.White} vs ${tags.Black}${tags.Result?' · '+tags.Result:''}${tags.TimeControl?' · '+tags.TimeControl:''}`:''}
 const pgnOut=()=>{const sans=main().slice(1).map(n=>n.san),t={...tags};if(!t.Event)t.Event='Tempo analysis';if(root0.st&&C.toFen(root0.st)!==C.START){t.SetUp='1';t.FEN=C.toFen(root0.st)}return C.makePgn(t,sans,t.Result||'*')};
 /* live engine */
 let curSearch=0;
 async function analyseNow(){const id=++curSearch;linesEl.innerHTML='';board.setAuto([]);
  const s=C.status(cur.st);if(s.over){linesEl.append(h('div',{class:'mu'},s.why[0].toUpperCase()+s.why.slice(1)+' — '+s.res));bar.set(s.res==='1-0'?1e4:s.res==='0-1'?-1e4:0,null,flipped);return}
  if(cur.ev&&cur.ev.depth>=20)show(cur.ev.lines);if(!live){return}
  const fen=C.toFen(cur.st);try{const r=await E().search(fen,{multipv:3,depth:24,onInfo:l=>{if(id===curSearch&&!dead)show(l)}});if(id===curSearch&&!dead)show(r.lines)}catch(e){console.error(e)}}
 function show(lines){cur.ev={lines,depth:lines[0]?lines[0].depth:0};linesEl.innerHTML='';const fen=C.toFen(cur.st);
  lines.forEach((l,i)=>{linesEl.append(h('div',{class:'line',onclick:()=>{const m=C.fromUci(cur.st,l.pv[0]);if(m)to(addMove(cur,m))}},h('b',null,fmtEval(l)),h('span',null,evalSan(fen,l.pv,8))))});
  if(lines.length)linesEl.append(h('div',{class:'sm mu',style:{marginTop:'4px'}},'Stockfish 19 · depth '+lines[0].depth));
  const l=lines[0];if(l)bar.set(l.cp||0,l.mate,flipped);const arr=[];lines.slice(0,2).forEach((l,i)=>{const m=C.fromUci(cur.st,l.pv[0]);if(m)arr.push({a:m.f,b:m.t,c:i?'b':'s',o:i?.5:.85,w:i?.07:.11})});board.setAuto(arr)}
 /* explorer */
 function explore(){clearTimeout(xTimer);xTimer=setTimeout(async()=>{try{const j=await net.api('/api/explorer?fen='+encodeURIComponent(C.toFen(cur.st)));xp.innerHTML='';
  if(!j.moves.length)return xp.append(h('div',{class:'mu sm'},'No games on this server reach this position yet.'));
  j.moves.forEach(m=>{const t=m.n;xp.append(h('div',{class:'xr',onclick:()=>{const mv=C.fromSan(cur.st,m.san);if(mv)to(addMove(cur,mv))}},h('b',null,m.san),h('div',{class:'bars'},h('i',{class:'w',style:{width:m.w/t*100+'%'}}),h('i',{class:'d',style:{width:m.d/t*100+'%'}}),h('i',{class:'l',style:{width:m.l/t*100+'%'}})),h('span',{class:'mu sm',style:{textAlign:'right'}},t)))});
  xp.append(h('div',{class:'sm mu',style:{marginTop:'6px'}},'Green = White wins, grey = draws, red = Black wins. '+j.source))}catch{}},250)}
 /* review */
 async function review(){if(reviewing)return;const nodes=main();if(nodes.length<2){toast('Play or load some moves first.');return}reviewing=true;const btn=document.getElementById('rvb');btn.disabled=true;progress.style.display='';rev=rev||new Engine();
  try{for(let i=0;i<nodes.length;i++){if(dead)return;const n=nodes[i],s=C.status(n.st);
    if(s.over){n.rv={cp:s.res==='1-0'?1e4:s.res==='0-1'?-1e4:0,best:null}}
    else{const r=await rev.search(C.toFen(n.st),{depth:14,movetime:350,multipv:1});const l=r.lines[0];n.rv={cp:lineCp(l),best:r.best}}
    progress.firstChild.style.width=(i+1)/nodes.length*100+'%'}
   classify(nodes);drawML();drawGraph();summary(nodes)}catch(e){console.error(e)}finally{reviewing=false;btn.disabled=false;btn.textContent='Re-run review';setTimeout(()=>progress.style.display='none',600)}}
 function classify(nodes){for(let i=1;i<nodes.length;i++){const n=nodes[i],p=nodes[i-1];if(!p.rv||!n.rv)continue;const sgn=p.st.t==='w'?1:-1,before=winPct(p.rv.cp*sgn),after=winPct(n.rv.cp*sgn),loss=Math.max(0,before-after);n.loss=loss;
   n.cls=n.uci===p.rv.best||loss<=0.5?'best':loss<=2?'exc':loss<=5?'good':loss<10?null:loss<20?'inacc':loss<30?'mist':'blun'}}
 function summary(nodes){sumEl.innerHTML='';const side=s=>{const mv=nodes.slice(1).filter((n,i)=>(i%2===0)===(s==='w')&&n.loss!=null);if(!mv.length)return null;const acc=mv.reduce((a,n)=>a+Math.max(0,Math.min(100,103.1668*Math.exp(-.04354*n.loss)-3.1669)),0)/mv.length;const c={};mv.forEach(n=>{if(n.cls)c[n.cls]=(c[n.cls]||0)+1});return{acc,c,len:mv.length}};
  const W=side('w'),B=side('b');if(!W&&!B)return;const col=(nm,x)=>x&&h('div',{class:'grow'},h('div',{style:{fontWeight:750}},nm),h('div',{class:'num',style:{fontSize:'28px',fontWeight:800,letterSpacing:'-.03em'}},x.acc.toFixed(1)+'%'),h('div',{class:'sm mu'},['blun','mist','inacc'].map(k=>x.c[k]?`${x.c[k]} ${CL[k][2].toLowerCase()}${x.c[k]>1&&k!=='inacc'?'s':x.c[k]>1?'ies':''}`:null).filter(Boolean).join(' · ')||'No serious errors'));
  sumEl.append(h('div',{class:'row',style:{marginTop:'12px',alignItems:'flex-start'}},col(tags.White||'White',W),col(tags.Black||'Black',B)),h('div',{class:'sm mu',style:{marginTop:'8px'}},'Method: Stockfish 19 at depth 14, per-move win-chance loss, accuracy = 103.17·e^(−0.0435·loss) − 3.17, simple average. Same formulas Lichess publishes; numbers will differ with engine depth.'));
  const bad=nodes.filter(n=>n.cls==='blun'||n.cls==='mist');if(bad.length)sumEl.append(h('div',{class:'row wrap',style:{marginTop:'8px'}},h('span',{class:'sm mu'},'Jump to:'),bad.slice(0,12).map(n=>h('button',{class:'sm',onclick:()=>to(n,null,true)},Math.ceil(n.ply/2)+(n.ply%2?'.':'…')+n.san))))}
 function drawGraph(){graphHost.innerHTML='';const nodes=main().filter(n=>n.rv);if(nodes.length<2)return;const W=600,H=120,all=main(),step=W/Math.max(1,all.length-1);let d='';const pts=all.map((n,i)=>[i*step,H-(n.rv?winPct(n.rv.cp):50)/100*H]);
  d=pts.map((p,i)=>(i?'L':'M')+p[0].toFixed(1)+','+p[1].toFixed(1)).join(' ');const idx=all.indexOf(cur);
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox',`0 0 ${W} ${H}`);svg.setAttribute('class','graph');svg.setAttribute('preserveAspectRatio','none');
  svg.innerHTML=`<rect width="${W}" height="${H}" fill="#0c1a22"/><path d="${d} L${W},${H} L0,${H}Z" fill="rgba(233,240,238,.85)"/><line x1="0" x2="${W}" y1="${H/2}" y2="${H/2}" stroke="rgba(12,26,34,.5)"/>${idx>=0?`<line x1="${idx*step}" x2="${idx*step}" y1="0" y2="${H}" stroke="#e3b95d" stroke-width="2"/>`:''}`;
  svg.onclick=e=>{const r=svg.getBoundingClientRect(),i=Math.round((e.clientX-r.left)/r.width*(all.length-1));to(all[Math.max(0,Math.min(all.length-1,i))],null,true)};graphHost.append(svg)}
 function importModal(){const ta=h('textarea',{placeholder:'Paste a PGN or a FEN…',style:{minHeight:'160px'}});const m=modal(h('div',null,h('h2',{style:{marginBottom:'12px'}},'Load a game or position'),ta,h('div',{class:'row',style:{marginTop:'12px'}},h('button',{class:'pri',onclick:()=>{const t=ta.value.trim();try{if(/^[\w\/]+ [wb] /.test(t)&&!t.includes('['))fresh(t);else loadPgn(t);m.close();board.update(cur.st,{instant:true});marks();drawML();analyseNow();explore();drawGraph();sumEl.innerHTML=''}catch(e){toast(e.message)}}},'Load'))))}
 const kd=e=>{if(/INPUT|TEXTAREA/.test(e.target.tagName))return;if(e.key==='ArrowLeft'&&cur.parent)to(cur.parent);else if(e.key==='ArrowRight'&&cur.children[0])to(cur.children[0]);else if(e.key==='ArrowUp')to(root0);else if(e.key==='ArrowDown')to(main().at(-1));else if(e.key==='f')board.setFlip(flipped=!flipped)};addEventListener('keydown',kd);
 board.update(cur.st,{instant:true});marks();drawML();analyseNow();explore();
 return()=>{dead=true;removeEventListener('keydown',kd);offs.forEach(f=>f());eng&&eng.destroy();rev&&rev.destroy();board.destroy()};
}
