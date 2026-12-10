// Yu-Gi-Oh Simulator FV1: works offline after the first visit.
const SHELL = "ygo-sim-fv1-18", RUNTIME = "ygo-sim-pics-1";
const FILES = ["./", "index.html", "manifest.webmanifest", "icon-192.png", "icon-512.png",
  "engine.js", "chunk-6GYI7QPM.js", "chunk-L5TW24SS.js", "ocgcore.sync-VACWSK37.js", "ocgcore.sync.wasm",
  "crimson.json", "strings.json", "scripts.json", "crimson-solver.js", "crimson-exec.js", "crimson-pack.js", "crimson-lines.json", "crimson-odds.json", "handtraps.json",
  "dm.json", "dm-scripts.json", "dm-solver.js", "dm-exec.js", "dm-pack.js",
  "elfnote.json", "elfnote-scripts.json", "engine-planner.js", "elf-pack.js", "cyber.json", "cyber-scripts.json", "second.js", "cyber2.json", "cyber2-scripts.json"];
self.addEventListener("install", e => { e.waitUntil(caches.open(SHELL).then(c => c.addAll(FILES))); self.skipWaiting(); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("ygo-sim-") && k !== SHELL && k !== RUNTIME).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", e => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET") return;
  if (url.hostname === "images.ygoprodeck.com" || url.hostname === "wsrv.nl" || url.hostname.startsWith("fonts.")) {
    e.respondWith(caches.open(RUNTIME).then(async c => { const hit = await c.match(e.request); if (hit) return hit;
      const res = await fetch(e.request); if (res.ok || res.type === "opaque") c.put(e.request, res.clone()).catch(() => {}); return res; }));
    return;
  }
  if (url.origin !== location.origin) return;
  // the page itself: newest first; the engine and data: saved copy first (they only change with a new version)
  const fresh = url.pathname.endsWith("/") || url.pathname.endsWith("index.html");
  if (fresh) e.respondWith(fetch(e.request).then(res => { const cp = res.clone(); caches.open(SHELL).then(c => c.put(e.request, cp)); return res; }).catch(() => caches.match(e.request)));
  else e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request)));
});
