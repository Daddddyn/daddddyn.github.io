import {h} from './ui.js';
import {store,pieceUrl} from './store.js';
const FILES='abcdefgh';
const COL={g:'rgba(98,199,150,.85)',s:'rgba(109,180,232,.85)',b:'rgba(243,213,142,.85)',r:'rgba(236,106,94,.8)'};
export class Board{
 constructor(host,o={}){
  this.o={flip:false,legalFrom:()=>[],canSelect:()=>false,onMove:()=>false,free:()=>false,...o};this.flip=!!this.o.flip;
  this.pcs=new Map();this.sel=null;this.targets=new Map();this.marks={};this.user=[];this.auto=[];this.st=null;this.drag=null;this.rc=null;this.last=null;
  this.wrap=h('div',{class:'bwrap'});this.frame=h('div',{class:'frame'});
  this.boardEl=h('div',{class:'board'});this.sqs=h('div',{class:'sqs'});this.pcl=h('div',{class:'pcs'});
  this.svg=document.createElementNS('http://www.w3.org/2000/svg','svg');this.svg.setAttribute('viewBox','0 0 8 8');this.svg.setAttribute('class','arrows');
  this.sqEls=Array.from({length:64},(_,s)=>h('div',{class:'s'}));
  this.boardEl.append(this.sqs,this.pcl,this.svg);this.frame.append(this.boardEl);this.wrap.append(this.frame);host.append(this.wrap);
  this.layout();this.setCoords(store.coords);
  const b=this.boardEl;b.addEventListener('pointerdown',e=>this.down(e));b.addEventListener('pointermove',e=>this.move(e));b.addEventListener('pointerup',e=>this.up(e));
  b.addEventListener('pointercancel',()=>this.cancelDrag());b.addEventListener('lostpointercapture',e=>{if(this.drag&&e.pointerId===this.drag.pid)this.cancelDrag()});b.addEventListener('contextmenu',e=>e.preventDefault());
  // iOS Safari still scrolls/bounces the page under a finger on the board in some cases; the board is a play surface, never a scroll surface
  const stop=e=>{if(e.cancelable)e.preventDefault()};b.addEventListener('touchstart',e=>{if(e.touches.length===1)stop(e)},{passive:false});b.addEventListener('touchmove',stop,{passive:false});
  this._blur=()=>this.cancelDrag();addEventListener('blur',this._blur);
 }
 xy(sq){return this.flip?[7-(sq&7),7-(sq>>3)]:[sq&7,sq>>3]}
 tr(sq){const[x,y]=this.xy(sq);return`translate(${x*100}%,${y*100}%)`}
 sqAt(e){const r=this.boardEl.getBoundingClientRect(),x=Math.floor((e.clientX-r.left)/r.width*8),y=Math.floor((e.clientY-r.top)/r.height*8);if(x<0||y<0||x>7||y>7)return-1;const d=y*8+x;return this.flip?63-d:d}
 layout(){this.sqs.innerHTML='';for(let d=0;d<64;d++){const s=this.flip?63-d:d,el=this.sqEls[s];el.innerHTML='';if(d%8===0)el.append(h('span',{class:'co r'},String(8-(s>>3))));if(d>=56)el.append(h('span',{class:'co f'},FILES[s&7]));this.sqs.append(el)}this.paint()}
 setCoords(v){this.frame.classList.toggle('nc',!v)}
 setFlip(f){this.flip=!!f;this.layout();for(const[sq,o]of this.pcs){o.el.classList.add('noanim');o.el.style.transform=this.tr(sq)}requestAnimationFrame(()=>this.pcs.forEach(o=>o.el.classList.remove('noanim')));this.drawShapes()}
 setMarks(m){this.marks=m||{};this.paint()}
 paint(){const m=this.marks;for(let s=0;s<64;s++){const e=this.sqEls[s],r=s>>3,f=s&7;let c='s '+((r+f)%2?'d':'l');
  if(store.highlights){if(m.last&&(s===m.last[0]||s===m.last[1]))c+=' last';if(m.hint&&m.hint.includes(s))c+=' hint'}
  if(s===m.check)c+=' chk';if(s===this.sel)c+=' sel';if(m.pm&&(s===m.pm[0]||s===m.pm[1]))c+=' pm';
  if(this.targets.has(s)&&store.legal)c+=' mv'+(this.targets.get(s)?' cp':'');e.className=c}}
 setPieces(){for(const o of this.pcs.values())o.el.style.backgroundImage=`url(${pieceUrl(o.p)})`}
 mk(p,sq,fade){const el=h('div',{class:'pc'+(fade?' in':'')});el.style.backgroundImage=`url(${pieceUrl(p)})`;el.style.transform=this.tr(sq);this.pcl.append(el);return{el,p}}
 /** Set position. opts.move={f,t} lets pieces glide (and promotions reuse the pawn element). opts.instant skips animation. */
 update(st,opts={}){const dg=this.drag,keepDrag=dg&&!opts.instant&&st.b[dg.sq]===dg.o.p&&(!opts.move||(opts.move.f!==dg.sq&&opts.move.t!==dg.sq)),ksel=this.sel;if(dg&&!keepDrag)this.cancelDrag();const prev=this.st;this.st=st;const np=new Map();st.b.forEach((p,i)=>{if(p)np.set(i,p)});
  const old=this.pcs,keep=new Map(),free=[];
  for(const[sq,o]of old){if(np.get(sq)===o.p){keep.set(sq,o);np.delete(sq)}else free.push([sq,o])}
  const take=(pred)=>{const i=free.findIndex(pred);return i<0?null:free.splice(i,1)[0]};
  const mv=opts.move;
  if(mv&&np.has(mv.t)){const f=take(([s])=>s===mv.f);if(f){const[,o]=f;o.p=np.get(mv.t);o.el.style.backgroundImage=`url(${pieceUrl(o.p)})`;o.el.style.transform=this.tr(mv.t);keep.set(mv.t,o);np.delete(mv.t)}}
  const near=(p,sq)=>{let bi=-1,bd=99;free.forEach(([s,o],i)=>{if(o.p!==p)return;const d=Math.max(Math.abs((s>>3)-(sq>>3)),Math.abs((s&7)-(sq&7)));if(d<bd){bd=d;bi=i}});return bi<0?null:free.splice(bi,1)[0]};
  for(const[sq,p]of[...np]){const f=(mv&&take(([s,o])=>s===mv.f&&o.p===p))||near(p,sq);
   if(f){f[1].el.style.transform=this.tr(sq);keep.set(sq,f[1])}else keep.set(sq,this.mk(p,sq,!opts.instant&&prev))}
  for(const[sq,o]of free){if(opts.instant)o.el.remove();else{o.el.classList.add('out');setTimeout(()=>o.el.remove(),260)}}
  if(opts.instant)for(const[sq,o]of keep){o.el.classList.add('noanim');o.el.style.transform=this.tr(sq)}
  this.pcs=keep;if(opts.instant)requestAnimationFrame(()=>keep.forEach(o=>o.el.classList.remove('noanim')));
  if(keepDrag){this.drag=dg;this.select(ksel);return}
  this.sel=null;this.targets=new Map();this.paint()}
 clearSel(){this.sel=null;this.targets=new Map();this.paint()}
 select(sq){this.sel=sq;this.targets=new Map(this.o.legalFrom(sq).map(m=>[m.t,m.cap]));this.paint()}
 down(e){
  if(e.button===2){this.rc=this.sqAt(e);return}
  if(e.button!==0)return;this.user.length&&(this.user=[],this.drawShapes());if(this.promoEl)return;
  const sq=this.sqAt(e);if(sq<0||!this.st)return;const p=this.st.b[sq];
  if(this.sel!=null&&this.sel!==sq&&(this.targets.has(sq)||(this.o.free()&&(!p||this.o.canSelect(sq,p)===false)))){this.tryMove(this.sel,sq);return}
  if(p&&this.o.canSelect(sq,p)){this.wasSel=this.sel===sq;this.select(sq);const o=this.pcs.get(sq);if(o){this.drag={sq,o,moved:false,x:e.clientX,y:e.clientY,pid:e.pointerId,touch:e.pointerType!=='mouse'};try{this.boardEl.setPointerCapture(e.pointerId)}catch{}}}
  else this.clearSel()}
 move(e){const d=this.drag;if(!d||e.pointerId!==d.pid)return;if(e.cancelable)e.preventDefault();if(!d.moved&&Math.hypot(e.clientX-d.x,e.clientY-d.y)<(d.touch?6:3))return;
  if(!d.moved){d.moved=true;d.o.el.classList.add('drag');d.o.el.classList.toggle('touch',d.touch);document.documentElement.classList.add('dragging')}
  // measure every frame: the page may have scrolled or resized since pickup, which is what pushed the piece off the cursor
  const r=this.pcl.getBoundingClientRect(),w=r.width/8;
  d.o.el.style.transform=`translate3d(${e.clientX-r.left-w/2}px,${e.clientY-r.top-w/2}px,0)`;
  const s=this.sqAt(e);if(s!==d.over){if(d.over!=null)this.sqEls[d.over].classList.remove('over');d.over=s;if(s>=0&&this.targets.has(s))this.sqEls[s].classList.add('over')}}
 up(e){if(this.drag&&e.pointerId!==this.drag.pid)return;if(e.button===2&&this.rc!=null){const s=this.sqAt(e);if(s>=0)this.shape(this.rc,s,e.shiftKey?'r':e.ctrlKey||e.altKey?'b':'g');this.rc=null;return}
  const d=this.drag;if(!d)return;this.drag=null;if(d.over!=null&&d.over>=0)this.sqEls[d.over].classList.remove('over');
  const s=this.sqAt(e);d.o.el.classList.remove('drag','touch');document.documentElement.classList.remove('dragging');
  if(d.moved){d.o.el.classList.add('noanim');requestAnimationFrame(()=>d.o.el.classList.remove('noanim'))}
  if(d.moved&&s>=0&&s!==d.sq&&(this.targets.has(s)||this.o.free())){if(!this.tryMove(d.sq,s))d.o.el.style.transform=this.tr(d.sq)}
  else{d.o.el.style.transform=this.tr(d.sq);if(!d.moved&&this.wasSel)this.clearSel()}}
 cancelDrag(){const d=this.drag;if(!d)return;this.drag=null;if(d.over!=null&&d.over>=0)this.sqEls[d.over].classList.remove('over');d.o.el.classList.remove('drag','touch');document.documentElement.classList.remove('dragging');
  const sq=[...this.pcs].find(([,o])=>o===d.o);d.o.el.style.transform=this.tr(sq?sq[0]:d.sq)}
 tryMove(f,t){const p=this.st.b[f],ms=this.o.legalFrom(f).filter(m=>m.t===t),promo=p&&p.toUpperCase()==='P'&&((t>>3)===0||(t>>3)===7)&&(ms.some(m=>m.promo)||(!ms.length&&this.o.free()));
  if(promo){if(store.autoq)return this.fin(f,t,'q');this.promo(f,t,p<'a');return true}
  return this.fin(f,t,null)}
 fin(f,t,pr){const ok=this.o.onMove(f,t,pr);if(!ok){this.clearSel();return false}this.sel=null;this.targets=new Map();this.paint();return true}
 promo(f,t,white){const[x,y]=this.xy(t),up=y!==0,el=h('div',{class:'promo'+(up?' up':''),style:{left:x*12.5+'%',[up?'bottom':'top']:'0'}}),dim=h('div',{class:'dim',onpointerdown:()=>close(true)});
  const close=c=>{el.remove();dim.remove();this.promoEl=null;if(c){this.clearSel();const o=this.pcs.get(f);if(o)o.el.style.transform=this.tr(f)}};
  for(const q of'qrbn'){const b=h('b',{onpointerdown:ev=>{ev.stopPropagation();close();this.fin(f,t,q)}});b.style.backgroundImage=`url(${pieceUrl(white?q.toUpperCase():q)})`;el.append(b)}
  this.promoEl=el;this.boardEl.append(dim,el)}
 shape(a,b,c){const i=this.user.findIndex(s=>s.a===a&&s.b===b);if(i>=0)this.user.splice(i,1);else this.user.push({a,b,c});this.drawShapes()}
 setAuto(list){this.auto=list||[];this.drawShapes()}
 clearShapes(){this.user=[];this.auto=[];this.drawShapes()}
 drawShapes(){const c=q=>{const[x,y]=this.xy(q);return[x+.5,y+.5]};let o='';
  for(const s of[...this.user,...this.auto]){const col=COL[s.c]||COL.g,[x1,y1]=c(s.a);
   if(s.a===s.b){o+=`<circle cx="${x1}" cy="${y1}" r=".44" fill="none" stroke="${col}" stroke-width=".07"/>`;continue}
   const[x2,y2]=c(s.b),dx=x2-x1,dy=y2-y1,L=Math.hypot(dx,dy),ux=dx/L,uy=dy/L,hl=.34,sx=x1+ux*.22,sy=y1+uy*.22,ex=x2-ux*(hl+.08),ey=y2-uy*(hl+.08),px=-uy,py=ux,w=s.w||.1;
   o+=`<g opacity="${s.o||.85}"><line x1="${sx}" y1="${sy}" x2="${ex}" y2="${ey}" stroke="${col}" stroke-width="${w}" stroke-linecap="round"/><polygon points="${x2-ux*.08},${y2-uy*.08} ${ex+px*.19},${ey+py*.19} ${ex-px*.19},${ey-py*.19}" fill="${col}"/></g>`}
  this.svg.innerHTML=o}
 destroy(){this.cancelDrag();removeEventListener('blur',this._blur);this.wrap.remove()}
}
/* tiny static board for lists */
export function miniBoard(fen){const C=window.Chess,st=C.fromFen(fen),b=h('div',{class:'b'});st.b.forEach((p,i)=>{const e=h('i',{class:((i>>3)+(i&7))%2?'d':'l'});if(p)e.style.backgroundImage=`url(${pieceUrl(p)})`;b.append(e)});return b}
