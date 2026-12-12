var CACHE = "ppb-v4";
var ASSETS = [
  "./",
  "./index.html",
  "./manifest.json",
  "./css/fonts.css",
  "./css/hub.css",
  "./js/palette.js",
  "./js/storage.js",
  "./js/draw.js",
  "./js/audio.js",
  "./js/hub.js",
  "./fonts/PressStart2P-Regular.woff2",
  "./fonts/VT323-Regular.woff2",
  "./icons/favicon-32.png",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-maskable-512.png",
  "./icons/apple-touch-icon.png",
  "./modules/gacha/index.js",
  "./modules/gacha/style.css",
  "./modules/gacha/sprite-data.js",
  "./modules/sanctuary/index.js",
  "./modules/sanctuary/style.css",
  "./modules/sanctuary/sprite-data.js",
  "./modules/pusher/index.js",
  "./modules/pusher/style.css",
  "./modules/pusher/sprite-data.js",
  "./modules/ledger/index.js",
  "./modules/ledger/style.css",
  "./modules/ledger/sprite-data.js",
  "./modules/frog/index.js",
  "./modules/frog/style.css",
  "./modules/antistress/index.js",
  "./modules/antistress/style.css"
];

self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (cache) {
      return cache.addAll(ASSETS);
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (key) { return key !== CACHE; }).map(function (key) {
        return caches.delete(key);
      }));
    }).then(function () {
      return self.clients.claim();
    })
  );
});

self.addEventListener("fetch", function (event) {
  var req = event.request;
  if (req.method !== "GET") return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  event.respondWith(
    caches.open(CACHE).then(function (cache) {
      return fetch(req).then(function (res) {
        if (res && res.ok) cache.put(req, res.clone());
        return res;
      }).catch(function () {
        return cache.match(req).then(function (hit) {
          if (hit) return hit;
          if (req.mode === "navigate") return cache.match("./index.html");
          return Response.error();
        });
      });
    })
  );
});
