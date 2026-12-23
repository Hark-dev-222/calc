/* Keeps a copy of the app's own code on the phone so it opens without internet.
   Only the files listed here are ever cached. Vault contents never pass through this. */
"use strict";
var CACHE = "calc-shell-v1";
var SHELL = ["./", "manifest.webmanifest", "apple-touch-icon.png", "icon-512.png"];
var PAGE = new URL("./", self.location).href;
var SHELL_URLS = SHELL.map(function (p) { return new URL(p, self.location).href; });
var WAIT_MS = 2500;   // on a weak signal, stop waiting and open the saved copy

self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) {
    return c.addAll(SHELL_URLS.map(function (u) { return new Request(u, { cache: "reload" }); }));
  }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (names) {
    return Promise.all(names.filter(function (n) { return n.indexOf("calc-shell-") === 0 && n !== CACHE; })
      .map(function (n) { return caches.delete(n); }));
  }).then(function () { return self.clients.claim(); }));
});

/* Newest version when online; saved copy when offline, slow, or the site errors. */
self.addEventListener("fetch", function (e) {
  if (e.request.method !== "GET") return;
  var url = e.request.url.split(/[?#]/)[0];
  if (url === PAGE + "index.html") url = PAGE;
  if (SHELL_URLS.indexOf(url) < 0) return;

  var fromNet = fetch(url, { cache: "no-cache" }).then(function (r) {
    if (!r.ok || r.redirected) throw new Error("bad response");
    var copy = r.clone();
    return caches.open(CACHE).then(function (c) { return c.put(url, copy); }).catch(function () {}).then(function () { return r; });
  });
  e.waitUntil(fromNet.catch(function () {}));

  e.respondWith(caches.open(CACHE).then(function (c) { return c.match(url); }).then(function (saved) {
    if (!saved) return fromNet;
    var slow = new Promise(function (res) { setTimeout(function () { res(saved); }, WAIT_MS); });
    return Promise.race([fromNet.catch(function () { return saved; }), slow]);
  }));
});
