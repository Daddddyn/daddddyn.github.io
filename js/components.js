import {h,fmtClock} from './ui.js';
import {pieceUrl} from './store.js';
const C=window.Chess;
const VAL={P:1,N:3,B:3,R:5,Q:9},INIT={P:8,N:2,B:2,R:2,Q:1};
export function material(st){const c={};st.b.forEach(p=>{if(p)c[p]=(c[p]||0)+1});const byW=[],byB=[];let diff=0;
 for(const k of'QRBNP'){const w=c[k]||0,b=c[k.toLowerCase()]||0;diff+=(w-b)*VAL[k];for(let i=0;i<INIT[k]-b;i++)byW.push(k.toLowerCase());for(let i=0;i<INIT[k]-w;i++)byB.push(k)}return{byW,byB,diff}}
export function playerBar(color){
 const av=h('div',{class:'av '+color},color==='w'?'W':'B'),name=h('div',{class:'nm'}),cap=h('div',{class:'cap'}),clock=h('div',{class:'clock'}),dot=h('span',{class:'dot'}),
  el=h('div',{class:'plr'},av,h('div',{class:'grow'},h('div',{class:'row',style:{gap:'6px'}},dot,name),cap),clock);
 return{el,clock,set(o){name.innerHTML='';name.append(o.name||'—');if(o.sub)name.append(h('small',null,o.sub));dot.style.display=o.online==null?'none':'';dot.className='dot'+(o.online?' on':'');
  cap.innerHTML='';(o.caps||[]).forEach(p=>cap.append(h('img',{src:pieceUrl(p),alt:''})));if(o.adv>0)cap.append(h('b',null,'+'+o.adv));
  clock.style.display=o.clock==null?'none':'';if(o.clock!=null){clock.textContent=fmtClock(o.clock);clock.classList.toggle('on',!!o.active);clock.classList.toggle('low',o.clock<10000&&o.clock>=0&&!!o.active)}}}}
export function moveList(host,onPick,{tall}={}){host.className='mvl'+(tall?' tall':'');
 return{render(sans,cur,marks){host.innerHTML='';sans.forEach((s,i)=>{if(i%2===0)host.append(h('div',{class:'n'},i/2+1));const m=marks&&marks[i];
  host.append(h('div',{class:'m'+(i+1===cur?' on':''),onclick:()=>onPick(i+1)},s,m?h('em',{class:'cl '+m.k,title:m.t},m.s):null))});
  keepInView(host,host.querySelector('.on'))}}}
export function evalBar(){const i=h('i'),t=h('span'),el=h('div',{class:'eb',title:'Engine evaluation (White advantage rises)'},i,t);
 return{el,set(cp,mate,flip){let p=mate!=null?(mate>0?100:0):50+50*(2/(1+Math.exp(-.00368208*cp))-1);if(mate===0)p=50;i.style.height=p+'%';
  el.style.transform=flip?'rotate(180deg)':'';t.style.transform=flip?'rotate(180deg)':'';const txt=mate!=null?'M'+Math.abs(mate):(Math.abs(cp)/100).toFixed(1);t.textContent=txt;t.style.top=(cp>=0&&mate==null||mate>0)?'auto':'2px';t.style.bottom=(cp>=0&&mate==null||mate>0)?'2px':'auto'}}}
export function resultInfo(res,why,me){const win=res==='1-0'?'w':res==='0-1'?'b':null;
 if(res==='*')return{title:'Game aborted',sub:why||'',k:'x'};
 if(!win)return{title:'Draw',sub:why,k:'d'};
 const name=win==='w'?'White':'Black';return{title:me?(me===win?'You won':'You lost'):name+' wins',sub:why,k:me?(me===win?'w':'l'):'n'}}
export const evalSan=(fen,pv,n=6)=>{try{let st=C.fromFen(fen),out=[];for(const u of pv.slice(0,n)){const m=C.fromUci(st,u);if(!m)break;const num=st.t==='w'?st.fm+'.':(out.length?'':st.fm+'…');out.push((num?num+' ':'')+C.san(st,m));st=C.apply(st,m)}return out.join(' ')}catch{return''}};
/* Scroll a list so el is visible WITHOUT scrolling the page (scrollIntoView also scrolls the window, which made the
   whole page jump on phones after every move). Works for vertical lists and the horizontal mobile move strip. */
export function keepInView(host,el){if(!host)return;if(!el){host.scrollTop=host.scrollHeight;host.scrollLeft=host.scrollWidth;return}
 const hr=host.getBoundingClientRect(),r=el.getBoundingClientRect();
 if(r.top<hr.top)host.scrollTop-=hr.top-r.top+4;else if(r.bottom>hr.bottom)host.scrollTop+=r.bottom-hr.bottom+4;
 if(r.left<hr.left)host.scrollLeft-=hr.left-r.left+8;else if(r.right>hr.right)host.scrollLeft+=r.right-hr.right+8}
