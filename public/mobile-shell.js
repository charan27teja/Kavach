// Separate registrations keep crew and quick-report shells out of each other's scope.
// Only cache fixed, public assets. Pairing, receipts, positions and assignments stay online.
const page=new URL(self.registration.scope).pathname;
const bundles={
  "/quick":["practice-report.js","resident-client.js","command-cities.js"],
  "/crew-practice.html":["crew-practice.js","crew.webmanifest","dom.js","coordination.css","practice-sync.js","kavach/marks/jal.svg"]
};
const paths=new Set([page,...[...bundles[page],"exercise-client.js","voice-report.js"].map(file=>"/"+file)]);
const prefix="kavach-mobile-"+page+"-";
const version=prefix+"v2";
self.addEventListener("install",event=>event.waitUntil((async()=>{
  const cache=await caches.open(version);
  await cache.addAll([...paths].map(path=>new Request(path,{cache:"reload"})));
  await self.skipWaiting();
})()));
self.addEventListener("activate",event=>event.waitUntil((async()=>{
  for(const key of await caches.keys()) if(key.startsWith(prefix)&&key!==version) await caches.delete(key);
  await self.clients.claim();
})()));
self.addEventListener("fetch",event=>{
  const request=event.request, url=new URL(request.url);
  if(request.method!=="GET" || url.origin!==self.location.origin || !paths.has(url.pathname) ||
     (request.mode==="navigate")!==(url.pathname===page)) return;
  event.respondWith((async()=>{
    try {
      const response=await fetch(request,{signal:AbortSignal.timeout(3500)});
      if(response.status<500) return response;
    } catch { /* Use a complete local shell if available. */ }
    return await caches.match(url.pathname,{cacheName:version}) || Response.error();
  })());
});
