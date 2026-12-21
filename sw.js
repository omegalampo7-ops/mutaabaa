/* متابعة — service worker: التطبيق يفتح من غير إنترنت */
var CACHE = 'mutaabaa-v7';
var SHELL = [
  './',
  './index.html',
  './style.css',
  './app.js',
  './data.json',
  './manifest.webmanifest',
  './fonts/cairo-arabic.woff2',
  './fonts/cairo-latin.woff2',
  './icon-192.png',
  './icon-512.png'
];

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(CACHE).then(function (c) {
      return Promise.all(SHELL.map(function (u) {
        return c.add(new Request(u, { cache: 'reload' })).catch(function () {});
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== CACHE; })
        .map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);

  // البيانات: نجرب الشبكة الأول، ولو فشلت نرجّع آخر نسخة محفوظة
  if (url.pathname.endsWith('/data.json')) {
    e.respondWith(
      fetch(req).then(function (r) {
        if (r && r.ok) {
          var copy = r.clone();
          caches.open(CACHE).then(function (c) { c.put('./data.json', copy); });
        }
        return r;
      }).catch(function () {
        return caches.match('./data.json').then(function (m) {
          return m || new Response('{}', { headers: { 'Content-Type': 'application/json' } });
        });
      })
    );
    return;
  }

  // التنقل: الصفحة من الكاش، ولو مش موجودة نجيبها من الشبكة
  if (req.mode === 'navigate') {
    e.respondWith(
      caches.match('./index.html').then(function (m) {
        return m || fetch(req);
      })
    );
    return;
  }

  // الباقى: الكاش الأول
  e.respondWith(
    caches.match(req).then(function (m) {
      return m || fetch(req).then(function (r) {
        if (r && r.ok && url.origin === location.origin) {
          var copy = r.clone();
          caches.open(CACHE).then(function (c) { c.put(req, copy); });
        }
        return r;
      });
    })
  );
});
