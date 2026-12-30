const CACHE='gym-app-lite-v25';
const ASSETS=['./','./index.html','./lite.css?v=25','./catalog.js?v=25','./state.js?v=25','./lite.js?v=25','./recovery.js?v=25','./recuperar.html','./custom.js?v=25','./rest-audio.js?v=25','./manifest.webmanifest','./icon.svg'];
// A new worker waits while an older app is open. Do not force a reload or
// remove caches needed by old clients. No user-data storage is ever cleared.
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS.map(u=>new Request(u,{cache:'reload'}))))));
self.addEventListener('message',e=>{if(e.data?.type==='SKIP_WAITING')e.waitUntil(self.skipWaiting())});
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{
 if(e.request.method!=='GET'||new URL(e.request.url).origin!==location.origin)return;
 const u=new URL(e.request.url),scope=new URL(self.registration.scope);
 if(!u.pathname.startsWith(scope.pathname))return;
 if(e.request.mode==='navigate'){
  const relative=u.pathname.slice(scope.pathname.length);
  const target=relative===''||relative==='index.html'?'./index.html':relative==='recuperar.html'?'./recuperar.html':null;
  if(target)e.respondWith(caches.open(CACHE).then(c=>c.match(target)).then(r=>r||fetch(e.request)));
  return;
 }
 e.respondWith(caches.open(CACHE).then(c=>c.match(e.request)).then(r=>r||caches.match(e.request)).then(r=>r||fetch(e.request)));
});
self.addEventListener('notificationclick',e=>{e.notification.close();e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(list=>list.length?list[0].focus():self.clients.openWindow('./')))});
