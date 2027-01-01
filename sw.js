// Rehmani Motors service worker — makes the site installable + offline-capable.
//
// Update strategy (important: Zeb updates cars/design often, changes must
// show quickly):
// - /api/*            : network only, never cached (leads + view counts live)
// - HTML / app.js / styles.css / cars.js / forms.js / drives.js / manifest
//                     : network-first, cache as offline fallback
// - photos.js, gallery/*.js, icons, fonts, images
//                     : cache-first (big, rarely change), refreshed in bg
// Bump VERSION when this file's logic changes; old caches are deleted.
var VERSION = "rm-v17";
var CACHE = "rehmani-" + VERSION;

self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (cache) {
      return cache.addAll([
        "/",
        "/index.html",
        "/manifest.webmanifest",
        "/icons/icon-192.png",
        "/icons/icon-512.png"
      ]);
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (key) {
        return key === CACHE ? null : caches.delete(key);
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

function isApi(url) {
  return url.pathname.indexOf("/api/") === 0;
}

function isFreshFirst(url) {
  // Code + inventory + pages: always try network first so updates are live.
  return /\.(html|css|webmanifest)$/.test(url.pathname) ||
    /\/(app|cars|forms|drives|auth)\.js$/.test(url.pathname) ||
    url.pathname === "/";
}

function isCacheFirst(url) {
  return /\/(photos\.js|gallery\/.*\.js)$/.test(url.pathname) ||
    /\.(png|jpg|jpeg|webp|svg|ico|woff2?)$/.test(url.pathname) ||
    url.hostname === "fonts.googleapis.com" ||
    url.hostname === "fonts.gstatic.com";
}

self.addEventListener("fetch", function (event) {
  var req = event.request;
  if (req.method !== "GET") return;
  var url = new URL(req.url);
  if (isApi(url)) return; // live data, never cache
  // Map tiles: network only, never cache (unbounded tile storage otherwise).
  if (/\.tile\.openstreetmap\.org$/.test(url.hostname)) return;

  // Page navigations: network-first, offline fallback to cached home.
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req).then(function (res) {
        var copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put(req, copy); });
        return res;
      }).catch(function () {
        return caches.match(req).then(function (hit) {
          return hit || caches.match("/index.html");
        });
      })
    );
    return;
  }

  if (isFreshFirst(url)) {
    event.respondWith(
      fetch(req).then(function (res) {
        if (res && res.ok) {
          var copy = res.clone();
          caches.open(CACHE).then(function (c) { c.put(req, copy); });
        }
        return res;
      }).catch(function () { return caches.match(req); })
    );
    return;
  }

  if (isCacheFirst(url)) {
    event.respondWith(
      caches.match(req).then(function (hit) {
        var network = fetch(req).then(function (res) {
          if (res && (res.ok || res.type === "opaque")) {
            var copy = res.clone();
            caches.open(CACHE).then(function (c) { c.put(req, copy); });
          }
          return res;
        }).catch(function () { return hit; });
        return hit || network;
      })
    );
    return;
  }
  // Everything else: plain network.
});
