import {h,icon,toast,modal,tcLabel,clsOf,logoSvg,toggle} from '../ui.js';
import {net} from '../net.js';
import {Board,miniBoard} from '../board.js';
const C=window.Chess;
const CATS={bullet:[[60,0],[120,1]],blitz:[[180,0],[180,2],[300,0],[300,3]],rapid:[[600,0],[600,5],[900,10]],classical:[[1800,0],[1800,20]]},TCS=[].concat(...Object.values(CATS));
/* Morphy vs. Duke of Brunswick & Count Isouard, Paris 1858 — public domain game, used as a living demo board */
const OPERA='e4 e5 Nf3 d6 d4 Bg4 dxe5 Bxf3 Qxf3 dxe5 Bc4 Nf6 Qb3 Qe7 Nc3 c6 Bg5 b5 Nxb5 cxb5 Bxb5+ Nbd7 O-O-O Rd8 Rxd7 Rxd7 Rd1 Qe6 Bxd7+ Nxd7 Qb8+ Nxb8 Rd8#'.split(' ');
export default function mount(root){
 let rated=!!(net.user&&!net.user.guest),cat='blitz',seeking=null,dead=false;const offs=[];
 const left=h('div',{class:'sheet'}),hero=h('div',{class:'demo'}),strip=h('div',{class:'strip'}),ratings=h('div'),live=h('div',{class:'mini'});
 root.append(h('div',{class:'page'},h('div',{class:'hero',style:{alignItems:'center'}},h('div',{class:'sheet'},h('div',null,h('h1',{class:'lead'},'Play chess.'),h('div',{class:'mu',style:{maxWidth:'44ch',fontSize:'15.5px'}},'Rated matchmaking, friend links, Stockfish, analysis and puzzles. Free, no ads, clocks kept by the server.')),strip,left,ratings),h('div',null,hero,live))));
 const sl=ms=>new Promise(r=>setTimeout(r,ms));
 /* demo board */
 const hb=new Board(hero,{});hb.frame.classList.add('nc');const cap=h('div',{class:'cap2'},h('span',null,h('b',null,'Morphy'),' vs. Duke of Brunswick & Count Isouard, Paris 1858'),h('span',{class:'num',id:'dm'}));hero.append(cap);
 (async()=>{let st=C.fromFen(C.START);while(!dead){hb.update(st,{instant:true});hb.setMarks({});cap.lastChild.textContent='';await sl(1400);let n=0;for(const s of OPERA){if(dead)return;const m=C.fromSan(st,s);if(!m)break;st=C.apply(st,m);hb.update(st,{move:m});hb.setMarks({last:[m.f,m.t],check:C.inCheck(st)?C.kingSq(st.b,st.t==='w'):-1});n++;cap.lastChild.textContent=(n%2?Math.ceil(n/2)+'. ':Math.ceil(n/2)+'… ')+s;await sl(s.includes('x')?1000:850)}await sl(3200);st=C.fromFen(C.START)}})();
 function drawLeft(){left.innerHTML='';
  if(seeking){const el=h('div',{class:'card seek'},h('div',{class:'m'},logoSvg('')),h('h2',null,'Finding an opponent…'),h('div',{class:'mu',id:'qinfo'},`${tcLabel(seeking)} · ${seeking.rated?'rated':'casual'}`),h('button',{onclick:()=>{net.send({t:'unseek'});seeking=null;drawLeft()}},'Cancel'));const s=el.querySelector('svg');s.setAttribute('width',56);s.setAttribute('height',56);return left.append(el)}
  left.append(h('div',{class:'row wrap',style:{justifyContent:'space-between'}},h('div',{class:'seg'},Object.keys(CATS).map(k=>h('button',{class:k===cat?'on':'',onclick:()=>{cat=k;drawLeft()}},k[0].toUpperCase()+k.slice(1)))),h('label',{class:'row',style:{gap:'10px',fontWeight:500}},'Rated',toggle(rated,v=>{rated=v}))),
   h('div',{class:'tcg'},CATS[cat].map(([base,inc])=>h('div',{class:'tc',role:'button',tabindex:0,onclick:()=>seek(base,inc),onkeydown:e=>e.key==='Enter'&&seek(base,inc)},h('b',null,tcLabel({base,inc})),h('span',null,rated?'Rated':'Casual')))),
   h('div',{class:'list'},h('div',{onclick:custom},icon('plus'),'Custom time control',icon('chev').classList.add('chev')||icon('chev')),h('div',{onclick:friend},icon('link'),'Play a friend',icon('chev')),h('a',{'data-l':1,href:'/computer'},icon('cpu'),'Play the computer',icon('chev'))),
   net.user&&net.user.guest?h('div',{class:'sm mu'},'You’re playing as a guest. Create a free account from the sidebar to keep your rating on any device.'):null);
  left.querySelectorAll('.list svg:last-child').forEach(x=>x.classList.add('chev'))}
 function seek(base,inc){if(!net.send({t:'seek',base,inc,rated})){toast('Not connected yet — try again in a second.');return}seeking={base,inc,rated};drawLeft()}
 function custom(){const mins=h('input',{type:'range',min:0,max:12,value:6,style:{width:'100%'}}),inc=h('input',{type:'range',min:0,max:60,value:0,style:{width:'100%'}}),M=[.25,.5,1,2,3,5,10,15,20,30,45,60,90],lab=h('b'),
   up=()=>lab.textContent=`${M[mins.value]<1?M[mins.value]*60+' sec':M[mins.value]+' min'} + ${inc.value} sec`;mins.oninput=inc.oninput=up;up();
  const mo=modal(h('div',null,h('h2',{style:{marginBottom:'14px'}},'Custom game'),h('div',{class:'field'},h('label',null,'Time per side'),mins),h('div',{class:'field'},h('label',null,'Increment'),inc),h('div',{style:{marginBottom:'14px'}},lab),h('button',{class:'pri',style:{width:'100%'},onclick:()=>{mo.close();seek(Math.round(M[mins.value]*60),+inc.value)}},'Find opponent')))}
 function friend(){const mins=h('select',null,TCS.map(([b,i])=>h('option',{value:b+'+'+i},tcLabel({base:b,inc:i})+' · '+clsOf({base:b,inc:i})))),col=h('select',null,h('option',{value:'r'},'Random'),h('option',{value:'w'},'I play White'),h('option',{value:'b'},'I play Black')),rt=h('select',null,h('option',{value:'0'},'Casual'),h('option',{value:'1'},'Rated'));
  mins.value='300+0';const mo=modal(h('div',null,h('h2',{style:{marginBottom:'14px'}},'Challenge a friend'),h('div',{class:'field'},h('label',null,'Time control'),mins),h('div',{class:'field'},h('label',null,'Colour'),col),h('div',{class:'field'},h('label',null,'Mode'),rt),h('button',{class:'pri',style:{width:'100%'},onclick:()=>{const[b,i]=mins.value.split('+').map(Number);mo.close();net.send({t:'challenge',base:b,inc:i,rated:rt.value==='1',color:col.value})}},'Create link')))}
 drawLeft();
 async function refresh(){try{const s=await net.api('/api/stats');strip.innerHTML='';strip.append(h('div',{class:'row',style:{gap:'7px'}},h('i',{class:'dot on'}),s.online+' online'),h('div',null,s.playing+' games in progress'),h('div',null,s.seeking+' searching'),h('div',null,s.games+' played here'));
  const l=await net.api('/api/live');live.innerHTML='';live.style.marginTop=l.games.length?'16px':'0';l.games.slice(0,2).forEach(g=>live.append(h('a',{href:'/g/'+g.id,'data-l':1},miniBoard(g.fen),h('div',{class:'sm',style:{marginTop:'6px',fontWeight:700}},g.w+' · '+g.b),h('div',{class:'sm mu'},tcLabel(g.tc)+' · '+g.rw+' / '+g.rb))));
  const u=net.user;if(u){ratings.innerHTML='';ratings.append(h('div',{class:'rt'},['bullet','blitz','rapid','classical'].map(c=>h('div',null,h('b',{class:'num'},u.ratings[c].r+(u.ratings[c].n<20?'?':'')),h('span',null,c+' · '+u.ratings[c].n)))))}}catch{}}
 refresh();const iv=setInterval(refresh,8000);
 offs.push(net.on('queue',m=>{const e=document.getElementById('qinfo');if(e&&seeking)e.textContent=`${tcLabel(seeking)} · ${seeking.rated?'rated':'casual'} · ${m.waited}s · rating window ±${m.range}`}),net.on('queue_off',()=>{seeking=null;drawLeft()}),net.on('user',refresh));
 return()=>{dead=true;clearInterval(iv);offs.forEach(f=>f());hb.destroy();if(seeking)net.send({t:'unseek'})};
}
