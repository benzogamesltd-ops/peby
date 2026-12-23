/* Кеш для работы без связи. Номер версии меняется при каждой публикации. Запросы к бирже (/api/) сюда не попадают. */
const CACHE="bpe-v39";
const CORE=["/","/token","/app/ui.css","/app/trade.css","/app/core.js","/app/shell.js","/app/shared.js","/app/ladder.js","/app/deal.js","/app/home.js","/app/rug.js","/app/trade.js","/app/chart.js","/i18n.js","/config.js","/data/people.js","/data/names.js","/data/coins.js","/data/bios.js","/data/news.js","/vendor/lightweight-charts.js","/fonts/manrope-cyrillic.woff2","/fonts/manrope-latin.woff2","/fonts/unbounded-cyrillic.woff2","/fonts/unbounded-latin.woff2","/manifest.webmanifest","/icons/heron.webp","/icons/heron-192.png","/logos/pahonia.webp"];
self.addEventListener("install",e=>e.waitUntil(caches.open(CACHE).then(c=>Promise.allSettled(CORE.map(u=>c.add(u)))).then(()=>self.skipWaiting())));
self.addEventListener("activate",e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==CACHE).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener("fetch",e=>{
  const r=e.request,u=new URL(r.url);if(r.method!=="GET"||u.origin!==location.origin||u.pathname.startsWith("/api/"))return;
  const still=/^\/(fonts|vendor|logos|icons)\//.test(u.pathname),key=u.origin+u.pathname;
  e.respondWith((async()=>{
    const c=await caches.open(CACHE);
    if(still){const h=await c.match(key);if(h)return h}
    try{const a=await fetch(r);if(a.ok&&a.type==="basic"&&!a.redirected)c.put(key,a.clone()).catch(()=>{});return a}
    catch(x){return await c.match(key)||(r.mode==="navigate"&&await c.match("/"))||Response.error()}
  })());
});
