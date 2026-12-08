/* Tempo chess rules — shared by server (authoritative) and browser. Board: 64-array, index 0 = a8. */
(function(root){
const NJ=[[1,2],[2,1],[-1,2],[-2,1],[1,-2],[2,-1],[-1,-2],[-2,-1]],KG=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
const isW=p=>p<'a',SQ=s=>'abcdefgh'[s&7]+(8-(s>>3)),SQI=n=>'abcdefgh'.indexOf(n[0])+(8-n[1])*8;
const START='rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
function fromFen(f){const[a,t,c,e,h,n]=f.trim().split(/\s+/),b=[];for(const ch of a){if(ch==='/')continue;if(ch>='1'&&ch<='8')for(let i=0;i<+ch;i++)b.push(0);else b.push(ch)}
 if(b.length!==64)throw new Error('bad fen');return{b,t:t||'w',c:(c&&c!=='-')?c:'',ep:(!e||e==='-')?-1:SQI(e),hm:+h||0,fm:+n||1}}
function toFen(s){let o='';for(let r=0;r<8;r++){let z=0;for(let f=0;f<8;f++){const p=s.b[r*8+f];if(p){if(z)o+=z;z=0;o+=p}else z++}if(z)o+=z;if(r<7)o+='/'}return o+' '+s.t+' '+(s.c||'-')+' '+(s.ep<0?'-':SQ(s.ep))+' '+s.hm+' '+s.fm}
const key=s=>toFen(s).split(' ').slice(0,4).join(' ');
function atk(b,s,w){const r=s>>3,f=s&7,pr=w?r+1:r-1;
 if(pr>=0&&pr<8)for(const d of[-1,1]){const cf=f+d;if(cf>=0&&cf<8&&b[pr*8+cf]===(w?'P':'p'))return 1}
 for(const[dr,dc]of NJ){const rr=r+dr,cc=f+dc;if(rr>=0&&rr<8&&cc>=0&&cc<8&&b[rr*8+cc]===(w?'N':'n'))return 1}
 for(const[dr,dc]of KG){const rr=r+dr,cc=f+dc;if(rr>=0&&rr<8&&cc>=0&&cc<8&&b[rr*8+cc]===(w?'K':'k'))return 1}
 for(let k=0;k<8;k++){const[dr,dc]=KG[k];let rr=r+dr,cc=f+dc;while(rr>=0&&rr<8&&cc>=0&&cc<8){const p=b[rr*8+cc];if(p){if(isW(p)===w&&(p.toUpperCase()==='Q'||p.toUpperCase()===(k<4?'R':'B')))return 1;break}rr+=dr;cc+=dc}}
 return 0}
function gen(st){const{b,t,c,ep}=st,w=t==='w',o=[];
 for(let s=0;s<64;s++){const p=b[s];if(!p||isW(p)!==w)continue;const u=p.toUpperCase(),r=s>>3,f=s&7,add=(to,pr,x)=>o.push({f:s,t:to,p:pr,x});
  if(u==='P'){const d=w?-1:1,r2=r+d,pm=r2===0||r2===7,push=to=>{if(pm)for(const q of'QRBN')add(to,w?q:q.toLowerCase());else add(to)};
   if(!b[r2*8+f]){push(r2*8+f);if(r===(w?6:1)&&!b[(r+2*d)*8+f])add((r+2*d)*8+f,0,'d')}
   for(const dc of[-1,1]){const cf=f+dc;if(cf<0||cf>7)continue;const to=r2*8+cf,q=b[to];if(q&&isW(q)!==w)push(to);else if(to===ep)add(to,0,'e')}}
  else if(u==='N'||u==='K'){for(const[dr,dc]of u==='N'?NJ:KG){const rr=r+dr,cc=f+dc;if(rr<0||rr>7||cc<0||cc>7)continue;const to=rr*8+cc,q=b[to];if(!q||isW(q)!==w)add(to)}
   if(u==='K'){const h=w?56:0;if(s===h+4&&!atk(b,s,!w)){
    if(c.includes(w?'K':'k')&&!b[h+5]&&!b[h+6]&&b[h+7]===(w?'R':'r')&&!atk(b,h+5,!w)&&!atk(b,h+6,!w))add(h+6,0,'c');
    if(c.includes(w?'Q':'q')&&!b[h+3]&&!b[h+2]&&!b[h+1]&&b[h]===(w?'R':'r')&&!atk(b,h+3,!w)&&!atk(b,h+2,!w))add(h+2,0,'c')}}}
  else for(let k=u==='B'?4:0;k<(u==='R'?4:8);k++){const[dr,dc]=KG[k];let rr=r+dr,cc=f+dc;while(rr>=0&&rr<8&&cc>=0&&cc<8){const to=rr*8+cc,q=b[to];if(!q)add(to);else{if(isW(q)!==w)add(to);break}rr+=dr;cc+=dc}}}
 return o}
function apply(st,m){const b=st.b.slice(),p=b[m.f],w=st.t==='w';b[m.t]=m.p||p;b[m.f]=0;
 if(m.x==='e')b[m.t+(w?8:-8)]=0;
 if(m.x==='c'){if(m.t>m.f){b[m.f+1]=b[m.f+3];b[m.f+3]=0}else{b[m.f-1]=b[m.f-4];b[m.f-4]=0}}
 let c=st.c;for(const s of[m.f,m.t]){const k={60:'KQ',63:'K',56:'Q',4:'kq',7:'k',0:'q'}[s];if(k)for(const ch of k)c=c.replace(ch,'')}
 const cap=st.b[m.t]||m.x==='e';
 return{b,t:w?'b':'w',c,ep:m.x==='d'?(m.f+m.t)/2:-1,hm:(p.toUpperCase()==='P'||cap)?0:st.hm+1,fm:st.fm+(w?0:1)}}
const kingSq=(b,w)=>b.indexOf(w?'K':'k'),inCheck=st=>atk(st.b,kingSq(st.b,st.t==='w'),st.t!=='w');
function legal(st){const w=st.t==='w';return gen(st).filter(m=>{const n=apply(st,m);return!atk(n.b,kingSq(n.b,w),!w)})}
function san(st,m,lg){lg=lg||legal(st);const b=st.b,p=b[m.f],u=p.toUpperCase();let s;
 if(m.x==='c')s=m.t>m.f?'O-O':'O-O-O';else{const cap=b[m.t]||m.x==='e';s='';
  if(u==='P'){if(cap)s+='abcdefgh'[m.f&7]}else{s+=u;const o=lg.filter(x=>x.f!==m.f&&b[x.f]===p&&x.t===m.t);if(o.length){const sf=o.some(x=>(x.f&7)===(m.f&7)),sr=o.some(x=>(x.f>>3)===(m.f>>3));s+=!sf?'abcdefgh'[m.f&7]:!sr?8-(m.f>>3):SQ(m.f)}}
  if(cap)s+='x';s+=SQ(m.t);if(m.p)s+='='+m.p.toUpperCase()}
 const n=apply(st,m);if(inCheck(n))s+=legal(n).length?'+':'#';return s}
const uci=m=>SQ(m.f)+SQ(m.t)+(m.p?m.p.toLowerCase():'');
function fromUci(st,u,lg){lg=lg||legal(st);const f=SQI(u.slice(0,2)),t=SQI(u.slice(2,4)),p=(u[4]||'').toLowerCase();return lg.find(m=>m.f===f&&m.t===t&&((m.p||'').toLowerCase()===p))||null}
function fromSan(st,s,lg){lg=lg||legal(st);const c=s.replace(/[+#!?]/g,'').replace(/0/g,'O');for(const m of lg)if(san(st,m,lg).replace(/[+#]/g,'')===c)return m;return null}
function status(st,keys){const lg=legal(st);if(!lg.length)return inCheck(st)?{over:1,res:st.t==='w'?'0-1':'1-0',why:'checkmate'}:{over:1,res:'1/2-1/2',why:'stalemate'};
 if(st.hm>=150)return{over:1,res:'1/2-1/2',why:'75-move rule'};
 const k=key(st);if(keys&&keys.filter(x=>x===k).length>=5)return{over:1,res:'1/2-1/2',why:'fivefold repetition'};
 const pcs=st.b.filter(p=>p&&p.toUpperCase()!=='K');
 if(!pcs.length||(pcs.length===1&&/[NBnb]/.test(pcs[0])))return{over:1,res:'1/2-1/2',why:'insufficient material'};
 if(pcs.every(p=>/[Bb]/.test(p))){const cols=new Set();st.b.forEach((p,i)=>{if(p&&/[Bb]/.test(p))cols.add(((i>>3)+(i&7))%2)});if(cols.size===1)return{over:1,res:'1/2-1/2',why:'insufficient material'}}
 return{over:0,check:inCheck(st),claim:st.hm>=100?'50-move rule':(keys&&keys.filter(x=>x===k).length>=3?'threefold repetition':null)}}
/** can this side win on time? (has mating material) */
function hasMaterial(st,w){const own=st.b.filter(p=>p&&isW(p)===w&&p.toUpperCase()!=='K');if(own.some(p=>/[PRQprq]/.test(p)))return true;if(own.length>=2)return true;
 const opp=st.b.filter(p=>p&&isW(p)!==w&&p.toUpperCase()!=='K');return own.length===1&&opp.some(p=>/[PNBpnb]/.test(p))}
function parsePgn(text){const tags={};text.replace(/\[(\w+)\s+"([^"]*)"\]/g,(_,k,v)=>{tags[k]=v});
 let body=text.replace(/\[[^\]]*\]/g,' ').replace(/\{[^}]*\}/g,' ').replace(/;[^\n]*/g,' ');let p;while(p!==body){p=body;body=body.replace(/\([^()]*\)/g,' ')}
 body=body.replace(/\$\d+/g,' ').replace(/\d+\.(\.\.)?/g,' ');
 let st=tags.FEN?fromFen(tags.FEN):fromFen(START);const start=toFen(st),moves=[],states=[st];
 for(const tk of body.split(/\s+/)){if(!tk||/^(1-0|0-1|1\/2-1\/2|\*)$/.test(tk))continue;const m=fromSan(st,tk);if(!m)throw new Error('Illegal or unreadable move: '+tk);moves.push({m,san:san(st,m)});st=apply(st,m);states.push(st)}
 return{tags,start,moves,states}}
function makePgn(tags,sans,res){let o='';for(const k in tags)o+=`[${k} "${String(tags[k]).replace(/"/g,"'")}"]\n`;o+='\n';let line='';sans.forEach((s,i)=>{line+=(i%2?'':(i/2+1)+'. ')+s+' '});return o+line+(res||'*')+'\n'}
const API={SQ,SQI,START,fromFen,toFen,key,atk,gen,apply,legal,san,uci,fromUci,fromSan,status,hasMaterial,inCheck,kingSq,isW,parsePgn,makePgn};
if(typeof module!=='undefined'&&module.exports)module.exports=API;else root.Chess=API;
})(typeof self!=='undefined'?self:this);
