const routes=[];let mountFn=null;
export const route=(p,fn)=>routes.push({re:new RegExp('^'+p.replace(/:(\w+)/g,'(?<$1>[^/]+)')+'/?$'),fn});
export function go(path,replace){if(path===location.pathname+location.search)return;history[replace?'replaceState':'pushState']({},'',path);resolve()}
export const onResolve=f=>mountFn=f;
export function resolve(){const p=location.pathname;for(const r of routes){const m=p.match(r.re);if(m)return mountFn(r.fn,{...(m.groups||{}),q:new URLSearchParams(location.search)},p)}mountFn(routes[0].fn,{q:new URLSearchParams()},'/')}
addEventListener('popstate',resolve);
document.addEventListener('click',e=>{const a=e.target.closest('a[data-l]');if(a&&!e.metaKey&&!e.ctrlKey&&e.button===0){e.preventDefault();go(a.getAttribute('href'))}});
