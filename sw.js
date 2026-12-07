const CACHE="bpe-v27";
const CORE=["/","/index.html","/token.html","/portfolio.html","/vote.html","/bpe.css","/core.js","/i18n.js","/i18n-dict.js","/extras.js","/extras.css","/config.js","/data/people.js","/data/coins.js","/data/bios.js","/legal.html","/news.html","/data/news.js","/data/bills.js","/manifest.webmanifest","/icons/icon-192.png","/icons/icon-512.png"];
self.addEventListener("install",e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(CORE)).then(()=>self.skipWaiting())));
self.addEventListener("activate",e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==CACHE).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener("fetch",e=>{if(e.request.method!=="GET")return;const u=new URL(e.request.url);if(u.origin!==location.origin)return;
 e.respondWith(fetch(e.request).then(r=>{const c=r.clone();caches.open(CACHE).then(x=>x.put(e.request,c));return r}).catch(()=>caches.match(e.request,{ignoreSearch:true}).then(r=>r||caches.match("/index.html"))))});
