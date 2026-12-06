const V = "hazbin-v2";
const CORE = ["index.html", "deck.html", "collection.html", "style.css", "common.js", "script.js", "deck.js", "collection.js", "cartes.json", "effets.json", "effets-schema.js",
  "simulateur.html", "sim.css", "sim-moteur.js", "sim-ia.js", "sim-ui.js", "sim-reseau.js", "sim-online.js"];
self.addEventListener("install", e => e.waitUntil(caches.open(V).then(c => c.addAll(CORE)).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => clients.claim())));
self.addEventListener("fetch", e => {
  const r = e.request, url = new URL(r.url);
  if (r.method !== "GET" || url.origin !== self.location.origin || /(admin|effets)\.(html|js)$/.test(url.pathname)) return;
  const cle = url.origin + url.pathname;
  e.respondWith((async () => {
    const cache = await caches.open(V);
    if (/\.(png|jpe?g|webp|gif|svg)$/i.test(url.pathname)) { // images : cache d'abord
      const hit = await cache.match(cle);
      if (hit) return hit;
      const res = await fetch(r);
      if (res.ok) cache.put(cle, res.clone());
      return res;
    }
    try { // reste : réseau d'abord, cache si hors ligne
      const res = await fetch(r);
      if (res.ok) cache.put(cle, res.clone());
      return res;
    } catch { return (await cache.match(cle)) || Response.error(); }
  })());
});
