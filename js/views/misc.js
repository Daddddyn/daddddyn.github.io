import {h,icon,toast,tcLabel,ago,toggle} from '../ui.js';
import {net} from '../net.js';
import {store,set,THEMES,PIECESETS,pieceUrl} from '../store.js';
import {miniBoard} from '../board.js';
import {go} from '../router.js';
import {play} from '../sound.js';
export async function watch(root){const grid=h('div',{class:'mini',style:{gridTemplateColumns:'repeat(auto-fill,minmax(220px,1fr))'}});
 root.append(h('div',{class:'page'},h('h1',{style:{marginBottom:'6px'}},'Watch'),h('div',{class:'mu',style:{marginBottom:'18px'}},'Games being played on this server right now. Highest-rated first.'),grid));
 const load=async()=>{try{const l=await net.api('/api/live');grid.innerHTML='';if(!l.games.length)grid.append(h('div',{class:'card empty',style:{gridColumn:'1/-1'}},'Nothing live at the moment.'));
  l.games.forEach(g=>grid.append(h('a',{href:'/g/'+g.id,'data-l':1},miniBoard(g.fen),h('div',{style:{marginTop:'8px',fontWeight:750}},g.w+' vs '+g.b),h('div',{class:'sm mu'},`${g.rw} · ${g.rb} · ${tcLabel(g.tc)} · ${g.rated?'rated':'casual'}`))))}catch{}};
 load();const iv=setInterval(load,5000);return()=>clearInterval(iv)}
export async function leaders(root){let c='blitz';const body=h('div'),seg=h('div',{class:'seg'});
 root.append(h('div',{class:'page',style:{maxWidth:'760px'}},h('h1',{style:{marginBottom:'14px'}},'Players'),seg,h('div',{style:{height:'14px'}}),h('div',{class:'card'},body)));
 async function load(){seg.innerHTML='';['bullet','blitz','rapid','classical'].forEach(k=>seg.append(h('button',{class:k===c?'on':'',onclick:()=>{c=k;load()}},k)));body.innerHTML='';
  try{const j=await net.api('/api/leaderboard?c='+c);if(!j.rows.length)body.append(h('div',{class:'empty'},'No ranked players yet in '+c+'. Play five rated games with a registered account to appear here.'));
   else body.append(h('table',null,h('tr',null,h('th',null,'#'),h('th',null,'Player'),h('th',{class:'r'},'Rating'),h('th',{class:'r'},'Games')),j.rows.map((r,i)=>h('tr',{class:'lnk',onclick:()=>go('/u/'+r.name)},h('td',null,i+1),h('td',{style:{fontWeight:700}},r.name),h('td',{class:'r num'},r.r),h('td',{class:'r num mu'},r.n)))),h('div',{class:'sm mu',style:{marginTop:'10px'}},j.note))}catch(e){body.append(h('div',{class:'empty'},e.message))}}
 load()}
export async function profile(root,{name}){let j;try{j=await net.api('/api/user/'+encodeURIComponent(name))}catch(e){root.append(h('div',{class:'card empty'},h('h2',null,e.message)));return}
 const u=j.user,tot=u.w+u.l+u.d||1;
 root.append(h('div',{class:'page',style:{maxWidth:'860px'}},h('div',{class:'row',style:{marginBottom:'16px'}},h('div',{class:'av w',style:{width:56,height:56,fontSize:24}},u.name[0].toUpperCase()),h('div',null,h('h1',null,u.name),h('div',{class:'mu sm row'},h('span',{class:'dot'+(j.online?' on':'')}),j.online?'Online':'Offline','· joined '+new Date(u.created).toLocaleDateString(),u.guest?'· guest':''))),
  h('div',{class:'card'},h('div',{class:'stat'},['bullet','blitz','rapid','classical'].map(c=>h('div',null,h('b',{class:'num'},u.ratings[c].r+(u.ratings[c].n<20?'?':'')),h('span',null,c+' · '+u.ratings[c].n)))),
   h('div',{class:'bars',style:{marginTop:'14px'}},h('i',{class:'w',style:{width:u.w/tot*100+'%'}}),h('i',{class:'d',style:{width:u.d/tot*100+'%'}}),h('i',{class:'l',style:{width:u.l/tot*100+'%'}})),h('div',{class:'sm mu',style:{marginTop:'6px'}},`${u.w} wins · ${u.d} draws · ${u.l} losses (rated and casual)`)),
  h('div',{style:{height:'14px'}}),h('div',{class:'card'},h('h3',null,'Recent games'),j.recent.length?h('table',null,j.recent.map(g=>{const me=g.w.id===u.id?'w':'b',res=g.res==='1/2-1/2'?'½':(g.res==='1-0')===(me==='w')?'W':'L',opp=me==='w'?g.b:g.w;
   return h('tr',{class:'lnk',onclick:()=>go('/analysis/'+g.id)},h('td',null,h('span',{class:'pill '+(res==='W'?'g':'')},res)),h('td',null,'vs '+opp.n+' ('+opp.r+')'),h('td',{class:'mu'},tcLabel(g.tc)+' '+g.cls),h('td',{class:'mu'},g.why),h('td',{class:'r mu'},ago(g.ts)))})):h('div',{class:'empty'},'No finished games yet.'))))}
export async function settings(root){const page=h('div',{class:'page',style:{maxWidth:'680px'}});root.append(page);
 const row=(label,ctl,sub)=>h('div',{class:'row',style:{padding:'12px 0',borderTop:'1px solid var(--line)'}},h('div',{class:'grow'},h('div',{style:{fontWeight:500}},label),sub?h('div',{class:'sm mu'},sub):null),ctl);
 const tog=(k,label,sub)=>row(label,toggle(store[k],v=>set(k,v)),sub);
 function draw(){page.innerHTML='';
  page.append(h('h1',{style:{marginBottom:'22px'}},'Settings'),
   h('div',{class:'card'},h('h3',null,'Appearance'),h('div',{class:'seg'},[['system','System'],['light','Light'],['dark','Dark']].map(([k,l])=>h('button',{class:(store.appearance||'system')===k?'on':'',onclick:()=>{set('appearance',k);draw()}},l))),
    h('h3',{style:{margin:'20px 0 10px'}},'Board'),h('div',{class:'thm'},Object.entries(THEMES).map(([k,[l,d]])=>h('button',{title:k,class:store.theme===k?'on':'',onclick:()=>{set('theme',k);draw()}},h('i',{style:{background:l}}),h('i',{style:{background:d}}),h('i',{style:{background:d}}),h('i',{style:{background:l}})))),
    h('h3',{style:{margin:'20px 0 10px'}},'Pieces'),h('div',{class:'pcset'},PIECESETS.map(p=>h('button',{class:store.pieces===p?'on':'',title:p,onclick:()=>{set('pieces',p);draw()}},h('img',{src:`/pieces/${p}/wN.svg`}),h('img',{src:`/pieces/${p}/bN.svg`}))))),
   h('div',{style:{height:'14px'}}),h('div',{class:'card'},h('h3',null,'Sound'),tog('sound','Sound effects'),row('Volume',h('input',{type:'range',min:0,max:1,step:.05,value:store.volume,style:{width:'160px'},oninput:e=>set('volume',+e.target.value),onchange:()=>play('cap')}))),
   h('div',{style:{height:'14px'}}),h('div',{class:'card'},h('h3',null,'Board behaviour'),tog('coords','Coordinates'),tog('highlights','Highlight last move'),tog('legal','Show legal moves'),tog('anim','Piece animation'),tog('premove','Premoves','Queue a move on your opponent’s turn.'),tog('autoq','Auto-queen','Promote to a queen without asking.'),tog('confirmResign','Confirm resign','Requires a second click.')),
   h('div',{class:'sm mu',style:{marginTop:'14px'}},'Settings are saved in this browser only.'))}
 draw()}
