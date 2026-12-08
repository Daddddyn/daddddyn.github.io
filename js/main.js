import {h,icon,logoSvg,toast,modal} from './ui.js';
import {apply,store} from './store.js';
import {net} from './net.js';
import {route,go,onResolve,resolve} from './router.js';
import lobby from './views/lobby.js';import game from './views/game.js';import computer from './views/computer.js';import analysis from './views/analysis.js';
import puzzles from './views/puzzles.js';import openings from './views/openings.js';import {watch,leaders,profile,settings} from './views/misc.js';
apply();
const NAV=[['Play',[['/','play','Play'],['/computer','cpu','Computer']]],['Learn',[['/puzzles','puzzle','Puzzles'],['/analysis','analysis','Analysis'],['/openings','book','Openings']]],['Community',[['/watch','eye','Watch'],['/players','trophy','Players']]]];
const app=document.getElementById('app'),main=h('main',{class:'main'}),rail=h('nav',{class:'rail'});
app.append(h('div',{class:'shell'},rail,main));
function drawRail(path){rail.innerHTML='';rail.append(h('a',{href:'/','data-l':1,class:'logo'},logoSvg(),'Tempo'));
 for(const[g,items]of NAV){rail.append(h('div',{class:'grp'},g));for(const[href,ic,label]of items)rail.append(h('a',{href,'data-l':1,class:'nav'+((href==='/'?path==='/'||path.startsWith('/g/'):path.startsWith(href))?' on':'')},icon(ic),label))}
 rail.append(h('a',{href:'/settings','data-l':1,class:'nav hide-m'+(path.startsWith('/settings')?' on':''),style:{marginTop:'6px'}},icon('gear'),'Settings'));
 const u=net.user;rail.append(h('div',{class:'me',onclick:accountModal},h('div',{class:'av'},u?u.name[0].toUpperCase():'?'),h('div',{class:'grow'},h('div',{style:{fontWeight:600,fontSize:'13px',lineHeight:1.2}},u?u.name:'Account'),h('div',{class:'mu',style:{fontSize:'11.5px'}},u?(u.guest?'Guest · sign up to save':u.ratings.blitz.r+' blitz'):''))))}
let cleanup=null,seq=0;
onResolve(async(fn,params,path)=>{const my=++seq;if(cleanup){try{cleanup()}catch(e){console.error(e)}cleanup=null}main.innerHTML='';drawRail(path);window.scrollTo(0,0);
 try{const c=await fn(main,params,{});if(my===seq)cleanup=c;else if(c)c()}catch(e){console.error(e);main.append(h('div',{class:'card empty'},'Something broke: '+e.message))}});
route('/',lobby);route('/g/:id',game);route('/computer',computer);route('/analysis',analysis);route('/analysis/:gid',analysis);route('/puzzles',puzzles);route('/openings',openings);route('/watch',watch);route('/players',leaders);route('/u/:name',profile);route('/settings',settings);
net.on('matched',m=>go('/g/'+m.id));net.on('challenge',m=>go('/g/'+m.id));
net.on('resume',m=>{if(!location.pathname.startsWith('/g/'))go('/g/'+m.id)});
net.on('error',m=>{if(!m.fatal)toast(m.msg)});
net.on('user',()=>drawRail(location.pathname));
const pill=h('div',{class:'netpill',role:'status','aria-live':'polite'},h('i'),h('span',null,''));document.body.append(pill);
let pillT;net.on('conn',m=>{clearTimeout(pillT);if(m.ok){pill.lastChild.textContent='Back online';pillT=setTimeout(()=>pill.classList.remove('show'),1400)}else{pill.lastChild.textContent='Connection lost — reconnecting…';pill.classList.add('show')}});
addEventListener('unhandledrejection',e=>console.warn('unhandled',e.reason));
export function accountModal(){const u=net.user,body=h('div'),m=modal(body);
 body.append(h('h2',null,u.name),h('p',{class:'mu'},'Signed in with Google. Your ratings and games follow this account on any device.'),h('div',{class:'row'},h('a',{class:'btn','data-l':1,href:'/u/'+u.name,onclick:()=>m.close()},'My profile'),h('button',{onclick:async()=>{m.close();await net.logout()}},'Sign out')))}
function boot(n=0){net.init().then(()=>resolve()).catch(e=>{main.innerHTML='';let left=Math.min(15,2+n*3);const msg=()=>`${e.message||'No response.'} Retrying in ${left}s.`;
 const sub=h('p',{class:'mu'},msg()),box=h('div',{class:'fatal'},h('h2',null,'Can’t reach the server'),sub,h('button',{class:'pri',onclick:()=>{clearInterval(t);boot(n+1)}},'Try now'));main.append(box);
 const t=setInterval(()=>{if(--left<=0){clearInterval(t);boot(n+1)}else sub.textContent=msg()},1000)})}
boot();
