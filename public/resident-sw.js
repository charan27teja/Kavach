// Bump with changes to the offline bundle. Never cache API traffic or user input.
const prefix = "pehara-resident-";
const version = prefix + "v29";
const before = "kavach-resident-"; // old name
const files = new Set(`
  resident resident.webmanifest resident.js resident-client.js resident-map.js resident-voice.js practice-sync.js
  dom.js command-art.js hazards.js command-cities.js vessel.js roads.js water-level.js
  command-directory.js command-map.js hazard-signs.js hazard-desks.js resident-outlook.js outlook.js plain-words.js live-series.js practice.js map.js flood-map.js danger-map.js
  emergency-data.js voice-report.js buildings.js city.js atlas/pm.js
  atlas/landmarks.js atlas/monument.js exercise-client.js
  vendor/maplibre/maplibre-gl.css vendor/maplibre/maplibre-gl.mjs vendor/maplibre/maplibre-gl-worker.mjs
  danger-view.js danger.js city-maps.js contours.js coast.js crew-plan.js musi-grid.js test-meters.js command-runs.js live-strip.js scenery.js river-height.js slopes.js danger-view.css
  city.css command.css flood-desk.css voice.css resident.css resident-outlook.css
  fonts/archivo.woff2 fonts/anek-telugu.woff2 fonts/anek-devanagari.woff2
  river.svg hyderabad.svg rescue.svg icons.svg cities.svg pehara/glyphs.svg
  pehara/cities/portraits.svg pehara/cities/street.svg pehara/cities/ground.svg
  pehara/wordmark.svg pehara/marks/jal.svg pehara/marks/pehara.svg pehara/marks/bhu.svg
  pehara/models/large/engine.webp pehara/models/large/truck.webp
  pehara/places.json pehara/practice.json geo/base.json geo/region.json geo/campus.json
`.trim().split(/\s+/).map(path => "/" + path));

self.addEventListener("install", event => event.waitUntil((async () => {
  const cache = await caches.open(version);
  await cache.addAll([...files].map(path => new Request(path, { cache: "reload" })));
  await self.skipWaiting();
})()));

self.addEventListener("activate", event => event.waitUntil((async () => {
  for (const name of await caches.keys()) {
    if ((name.startsWith(prefix) && name !== version) || name.startsWith(before)) await caches.delete(name);
  }
  await self.clients.claim();
})()));

self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  const navigation = request.mode === "navigate";
  const path = navigation && url.pathname === "/resident/" ? "/resident" : url.pathname;
  if (!files.has(path) || navigation !== (path === "/resident")) return;
  event.respondWith((async () => {
    try {
      const response = await fetch(request, { signal: AbortSignal.timeout(4000) });
      if (response.ok || response.status < 500) return response;
    } catch { /* Use the last complete bundle when unreachable. */ }
    return await caches.match(path, { cacheName: version }) || Response.error();
  })());
});
