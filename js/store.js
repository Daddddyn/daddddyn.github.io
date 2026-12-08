const D={theme:'green',pieces:'celtic',appearance:'system',sound:true,volume:.7,coords:true,highlights:true,anim:true,premove:true,autoq:true,legal:true,confirmResign:true,cpuHist:{}};
let S={...D};try{Object.assign(S,JSON.parse(localStorage.getItem('tempo.s')||'{}'))}catch{}
const subs=new Set();
export const store=S;export const sub=f=>(subs.add(f),()=>subs.delete(f));
export function set(k,v){S[k]=v;try{localStorage.setItem('tempo.s',JSON.stringify(S))}catch{}apply();subs.forEach(f=>f(k,v))}
export function apply(){if(!THEMES[S.theme])S.theme='green';if(!PIECESETS.includes(S.pieces))S.pieces='celtic';const r=document.documentElement;r.dataset.theme=S.theme;if(S.appearance==='dark'||S.appearance==='light')r.dataset.ap=S.appearance;else delete r.dataset.ap;document.body.classList.toggle('noanim',!S.anim)}
export const THEMES={green:['#ecefd6','#769656'],walnut:['#f0dcb8','#ad7f56'],slate:['#e3e7ec','#7a8da3'],sand:['#f2e8d2','#c3a074'],graphite:['#c8cacf','#5d636c']};
export const PIECESETS=['celtic','merida','cburnett','chessnut'];
export const pieceUrl=p=>`/pieces/${S.pieces}/${p<'a'?'w':'b'}${p.toUpperCase()}.svg`;
