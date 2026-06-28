/* MABS — Construindo Produtos com IA — Service Worker
   Cache-first for locals, stale-while-revalidate for fonts CDN.
   Guarded for non-GET and file:// (never registered on file://). */
const CACHE = "mabs-produtos-ia-v1";
const ASSETS = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./favicon.svg",
  "./icon-192.png",
  "./icon-512.png",
  "./og-image.png"
];

self.addEventListener("install", function(e){
  self.skipWaiting();
  e.waitUntil(
    caches.open(CACHE).then(function(c){
      return c.addAll(ASSETS.map(function(a){ return a; })).catch(function(){ /* ignore individual failures */ });
    })
  );
});

self.addEventListener("activate", function(e){
  e.waitUntil(
    caches.keys().then(function(keys){
      return Promise.all(keys.filter(function(k){ return k !== CACHE; }).map(function(k){ return caches.delete(k); }));
    }).then(function(){ return self.clients.claim(); })
  );
});

self.addEventListener("fetch", function(e){
  var req = e.request;
  // Guard: only GET
  if (req.method !== "GET") return;
  var url = new URL(req.url);
  // Skip chrome-extension and non-http
  if (url.protocol !== "http:" && url.protocol !== "https:") return;

  // CDN fonts: stale-while-revalidate
  if (url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com" || url.hostname === "api.fontshare.com") {
    e.respondWith(
      caches.open(CACHE).then(function(c){
        return c.match(req).then(function(cached){
          var net = fetch(req).then(function(resp){
            if (resp && resp.status === 200) c.put(req, resp.clone());
            return resp;
          }).catch(function(){ return cached; });
          return cached || net;
        });
      })
    );
    return;
  }

  // Same-origin: cache-first with navigation fallback
  if (url.origin === self.location.origin) {
    e.respondWith(
      caches.match(req).then(function(cached){
        if (cached) return cached;
        return fetch(req).then(function(resp){
          if (resp && resp.status === 200 && req.method === "GET") {
            var clone = resp.clone();
            caches.open(CACHE).then(function(c){ c.put(req, clone); }).catch(function(){});
          }
          return resp;
        }).catch(function(){
          if (req.mode === "navigate") return caches.match("./");
          return new Response("", {status: 504, statusText: "Offline"});
        });
      })
    );
    return;
  }

  // Other cross-origin: try network, fallback to cache
  e.respondWith(
    fetch(req).catch(function(){
      return caches.match(req).then(function(c){ return c || new Response("", {status: 504}); });
    })
  );
});
