import {h,icon,toast} from '../ui.js';
import {net} from '../net.js';
import {Board} from '../board.js';
import {moveSound,play} from '../sound.js';
const C=window.Chess,O=window.Openings;
export default function mount(root){
 let st=C.fromFen(C.START),sans=[],ucis=[],trainer=null,xT=0;
 const host=h('div'),nameEl=h('h2'),sub=h('div',{class:'mu sm'}),xp=h('div'),list=h('div',{style:{maxHeight:'300px',overflow:'auto'}}),mlEl=h('div',{class:'sm',style:{minHeight:'22px'}}),tmsg=h('div');
 root.append(h('div',{class:'page'},h('div',{class:'gl'},h('div',{class:'gcol'},host),h('div',{class:'panel'},
  h('div',{class:'card'},nameEl,sub,mlEl,h('div',{class:'row wrap',style:{marginTop:'10px'}},h('button',{class:'sm',onclick:()=>step(-1)},icon('undo'),'Back'),h('button',{class:'sm',onclick:reset},'Reset'),h('button',{class:'sm',onclick:()=>board.setFlip(!board.flip)},icon('flip'),'Flip')),tmsg),
  h('div',{class:'card'},h('h3',null,'Played on this server'),xp),
  h('div',{class:'card'},h('h3',null,'Opening book · tap to load, or practise it'),list)))));
 const board=new Board(host,{legalFrom:sq=>{const seen=new Set(),o=[];for(const m of C.legal(st))if(m.f===sq&&!seen.has(m.t)){seen.add(m.t);o.push({t:m.t,cap:!!(st.b[m.t]||m.x==='e'),promo:!!m.p})}return o},
  canSelect:(sq,p)=>C.isW(p)===(st.t==='w')&&(!trainer||st.t===trainer.me),onMove:(f,t,pr)=>{const m=C.legal(st).find(x=>x.f===f&&x.t===t&&(x.p||'').toLowerCase()===(pr||''));if(!m)return false;if(trainer)return trainerMove(m);push(m);return true}});
 function push(m,anim=true){const sn=C.san(st,m),cap=!!(st.b[m.t]||m.x==='e');sans.push(sn);ucis.push(C.uci(m));st=C.apply(st,m);board.update(st,{move:m});moveSound(sn,cap);board.setMarks({last:[m.f,m.t]});draw()}
 function step(d){if(d<0&&sans.length){trainer=null;sans.pop();ucis.pop();st=C.fromFen(C.START);for(const u of ucis)st=C.apply(st,C.fromUci(st,u));board.update(st);board.setMarks({});draw()}}
 function reset(){trainer=null;st=C.fromFen(C.START);sans=[];ucis=[];board.update(st);board.setMarks({});tmsg.innerHTML='';draw()}
 function draw(){const nm=O.nameFor(sans);nameEl.textContent=nm||(sans.length?'Unnamed line':'Starting position');sub.textContent=sans.length?'':'Make moves, or pick a line below.';
  mlEl.innerHTML='';sans.forEach((s,i)=>mlEl.append((i%2?'':(i/2+1)+'. ')+s+' '));
  clearTimeout(xT);xT=setTimeout(async()=>{try{const j=await net.api('/api/explorer?fen='+encodeURIComponent(C.toFen(st)));xp.innerHTML='';if(!j.moves.length)return xp.append(h('div',{class:'mu sm'},'No games on this server reach this position yet. Play some and this fills in.'));
   j.moves.forEach(m=>{const t=m.n;xp.append(h('div',{class:'xr',onclick:()=>{if(trainer)return;const mv=C.fromSan(st,m.san);if(mv)push(mv)}},h('b',null,m.san),h('div',{class:'bars'},h('i',{class:'w',style:{width:m.w/t*100+'%'}}),h('i',{class:'d',style:{width:m.d/t*100+'%'}}),h('i',{class:'l',style:{width:m.l/t*100+'%'}})),h('span',{class:'mu sm',style:{textAlign:'right'}},t)))})}catch{}},200)}
 function loadLine(o){reset();for(const s of o.seq){const m=C.fromSan(st,s);if(!m)break;sans.push(C.san(st,m));ucis.push(C.uci(m));st=C.apply(st,m)}board.update(st,{instant:true});const lm=ucis.length?C.fromUci(C.fromFen(C.START),ucis[0]):null;board.setMarks({});draw()}
 function practise(o,me){reset();trainer={o,me,i:0};board.setFlip(me==='b');tmsg.innerHTML='';tmsg.append(h('div',{class:'banner',style:{marginTop:'10px'}},h('b',null,'Practising: '+o.name),h('div',{class:'sm mu'},'Play your side of the line from memory.'),h('div',{id:'tp',class:'sm',style:{marginTop:'4px'}},'')));if(me==='b')reply()}
 function reply(){const t=trainer;if(!t)return;if(t.i>=t.o.seq.length)return done();const m=C.fromSan(st,t.o.seq[t.i]);setTimeout(()=>{if(trainer!==t)return;push(m);t.i++;if(t.i>=t.o.seq.length)done()},450)}
 function done(){play('win');const e=document.getElementById('tp');if(e)e.textContent='Line complete — that’s '+trainer.o.name+'.'}
 function trainerMove(m){const t=trainer,exp=t.o.seq[t.i];if(!exp)return false;if(C.san(st,m).replace(/[+#]/g,'')!==exp){play('error');const e=document.getElementById('tp');if(e)e.textContent=`Not the book move. Expected ${exp}.`;return false}
  push(m);t.i++;if(t.i>=t.o.seq.length){done();return true}reply();return true}
 const groups=new Map();for(const o of O.OPEN){const k=o.seq[0]+(o.seq.length>1?'':'');}
 O.OPEN.filter(o=>o.seq.length>=2||true).sort((a,b)=>a.seq.join(' ').localeCompare(b.seq.join(' '))).forEach(o=>list.append(h('div',{class:'row',style:{padding:'5px 4px',borderTop:'1px solid var(--line)'}},h('div',{class:'grow',style:{cursor:'pointer'},onclick:()=>loadLine(o)},h('div',{style:{fontWeight:700}},o.name),h('div',{class:'sm mu'},o.seq.map((s,i)=>(i%2?'':(i/2+1)+'. ')+s).join(' '))),h('button',{class:'sm',title:'Practise as White',onclick:()=>practise(o,'w')},'W'),h('button',{class:'sm',title:'Practise as Black',onclick:()=>practise(o,'b')},'B'))));
 board.update(st,{instant:true});draw();
 return()=>board.destroy();
}
