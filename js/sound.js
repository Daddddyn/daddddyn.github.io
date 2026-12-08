import {store} from './store.js';
let AC,out;
function ctx(){if(!AC){AC=new(window.AudioContext||window.webkitAudioContext)();const c=AC.createDynamicsCompressor();out=AC.createGain();out.connect(c).connect(AC.destination)}if(AC.state==='suspended')AC.resume();out.gain.value=store.volume;return AC}
addEventListener('pointerdown',()=>{try{ctx()}catch{}},{once:true,capture:true});
const at=(t)=>ctx().currentTime+t;
function tone(f,type,t0,d,g,to){const c=ctx(),o=c.createOscillator(),a=c.createGain();o.type=type;o.frequency.setValueAtTime(f,at(t0));if(to)o.frequency.exponentialRampToValueAtTime(to,at(t0+d));a.gain.setValueAtTime(0.0001,at(t0));a.gain.exponentialRampToValueAtTime(g,at(t0+.006));a.gain.exponentialRampToValueAtTime(.0001,at(t0+d));o.connect(a).connect(out);o.start(at(t0));o.stop(at(t0+d+.03))}
let NB;function noise(t0,d,fq,q,g){const c=ctx();if(!NB){NB=c.createBuffer(1,c.sampleRate,c.sampleRate);const x=NB.getChannelData(0);for(let i=0;i<x.length;i++)x[i]=Math.random()*2-1}const s=c.createBufferSource(),f=c.createBiquadFilter(),a=c.createGain();s.buffer=NB;f.type='bandpass';f.frequency.value=fq;f.Q.value=q;a.gain.setValueAtTime(g,at(t0));a.gain.exponentialRampToValueAtTime(.0001,at(t0+d));s.connect(f).connect(a).connect(out);s.start(at(t0),Math.random()*.5);s.stop(at(t0+d+.02))}
const thock=(t=0,w=1)=>{const v=.94+Math.random()*.12;noise(t,.045,1500*v,1.4,.9*w);noise(t,.07,620*v,2.2,.8*w);tone(150*v,'sine',t,.11,.55*w,62)};
const S={
 move:()=>thock(0,1),
 cap:()=>{thock(0,1.25);noise(.035,.08,2600,1,.35);tone(95,'sine',.02,.16,.5,48)},
 castle:()=>{thock(0,1);thock(.13,.9)},
 check:()=>{thock(0,1);tone(740,'triangle',.04,.28,.12);tone(1110,'triangle',.1,.3,.09)},
 promote:()=>{thock(0,1);[660,880,1320].forEach((f,i)=>tone(f,'triangle',.05+i*.07,.26,.1))},
 start:()=>{[392,494,587].forEach((f,i)=>tone(f,'sine',i*.05,.5,.1))},
 win:()=>{[523,659,784,1047].forEach((f,i)=>tone(f,'triangle',i*.1,.55,.13))},
 lose:()=>{[392,330,262].forEach((f,i)=>tone(f,'triangle',i*.16,.6,.11))},
 draw:()=>{[440,440].forEach((f,i)=>tone(f,'sine',i*.14,.5,.1))},
 tick:()=>tone(1000,'sine',0,.04,.08),
 notify:()=>{tone(880,'sine',0,.16,.1);tone(1175,'sine',.1,.2,.09)},
 error:()=>{tone(180,'sawtooth',0,.18,.07,120)}};
export const play=k=>{if(!store.sound||!S[k])return;try{S[k]()}catch{}};
export const moveSound=(san,cap)=>play(/[+#]/.test(san)?'check':/=/.test(san)?'promote':/^O-O/.test(san)?'castle':cap||/x/.test(san)?'cap':'move');
