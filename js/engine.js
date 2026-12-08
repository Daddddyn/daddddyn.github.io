/* Stockfish 19 (lite, single-thread WASM) running in a Web Worker. */
export class Engine{
 constructor(){this.w=new Worker('/engine/stockfish-19-lite-single.js');this.ls=new Set();this.running=null;
  this.w.onmessage=e=>{const l=String(e.data);this.ls.forEach(f=>f(l))};this.w.onerror=e=>console.error('engine',e.message);
  this.ready=this.cmd('uci','uciok').then(()=>this.cmd('isready','readyok'));this.opts={}}
 send(c){this.w.postMessage(c)}
 cmd(c,until){return new Promise(res=>{const f=l=>{if(l.startsWith(until)){this.ls.delete(f);res(l)}};this.ls.add(f);this.send(c)})}
 async opt(n,v){if(this.opts[n]===v)return;this.opts[n]=v;this.send(`setoption name ${n} value ${v}`)}
 stop(){if(this.running)this.send('stop')}
 /** opts: depth, movetime, multipv, elo (null=full), skill, onInfo(lines) -> {best, lines} */
 async search(fen,o={}){
  await this.ready;if(this.running){this.send('stop');await this.running.catch(()=>{})}
  await this.opt('MultiPV',o.multipv||1);await this.opt('Hash',32);
  if(o.elo){await this.opt('UCI_LimitStrength','true');await this.opt('UCI_Elo',o.elo);await this.opt('Skill Level',20)}
  else{await this.opt('UCI_LimitStrength','false');await this.opt('Skill Level',o.skill==null?20:o.skill)}
  await this.cmd('isready','readyok');
  const turn=fen.split(' ')[1],lines=[];
  const p=new Promise(res=>{const f=l=>{
    if(l.startsWith('info')&&l.includes(' pv ')){const g=k=>{const m=l.match(new RegExp(' '+k+' (-?\\d+)'));return m?+m[1]:null};
     const i=(g('multipv')||1)-1,cp=l.match(/score cp (-?\d+)/),mt=l.match(/score mate (-?\d+)/),sgn=turn==='w'?1:-1;
     lines[i]={depth:g('depth'),cp:cp?sgn*+cp[1]:null,mate:mt?sgn*+mt[1]:null,pv:l.split(' pv ')[1].trim().split(' '),nodes:g('nodes')};if(o.onInfo)o.onInfo(lines.filter(Boolean))}
    else if(l.startsWith('bestmove')){this.ls.delete(f);this.running=null;res({best:l.split(' ')[1],lines:lines.filter(Boolean)})}};this.ls.add(f)});
  this.running=p;this.send('position fen '+fen);
  this.send('go'+(o.depth?' depth '+o.depth:'')+(o.movetime?' movetime '+o.movetime:'')+(!o.depth&&!o.movetime?' infinite':''));
  return p}
 destroy(){try{this.send('quit')}catch{}this.w.terminate()}}
export const winPct=cp=>50+50*(2/(1+Math.exp(-.00368208*cp))-1);
export const lineCp=l=>l?(l.mate!=null?(l.mate>0?10000-l.mate:-10000-l.mate):l.cp):0;
export const fmtEval=l=>!l?'…':l.mate!=null?(l.mate>0?'#'+l.mate:'-#'+Math.abs(l.mate)):((l.cp>0?'+':'')+(l.cp/100).toFixed(1));
