/* Static offline app shell for the Nepali Śrīmad-Bhāgavatam study app. */
'use strict';

const CACHE_PREFIX = 'bhagavata-study-';
const CACHE_NAME = `${CACHE_PREFIX}v16`;
const MANIFEST_URL = new URL('./manifest.webmanifest', self.location.href).href;
const APP_SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './assets/styles.css',
  './assets/app.js',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  './assets/icons/maskable-512.png',
  ...Array.from({ length: 12 }, (_, i) => `./data/canto-${String(i + 1).padStart(2, '0')}.js`),
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      // "reload" bypasses the HTTP cache, so a new worker never stores stale files.
      .then((cache) => cache.addAll(APP_SHELL.map((url) => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys
        .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
        .map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then(async (response) => {
          if (response.ok) {
            await caches.open(CACHE_NAME).then((cache) => cache.put('./index.html', response.clone()));
          }
          return response;
        })
        .catch(async () => {
          const cache = await caches.open(CACHE_NAME);
          return (await cache.match(request)) || (await cache.match('./index.html'));
        })
    );
    return;
  }

  // The manifest carries the app's identity. A stale copy can make the browser
  // treat this site as a different, already installed app, so always ask the
  // network first and keep the cached copy only as an offline fallback.
  if (url.href === MANIFEST_URL) {
    event.respondWith(
      fetch(MANIFEST_URL, { cache: 'no-cache' })
        .then(async (response) => {
          if (response.ok) {
            const cache = await caches.open(CACHE_NAME);
            await cache.put(MANIFEST_URL, response.clone());
          }
          return response;
        })
        .catch(async () => {
          const cache = await caches.open(CACHE_NAME);
          return (await cache.match(MANIFEST_URL)) || Response.error();
        })
    );
    return;
  }

  event.respondWith(
    caches.open(CACHE_NAME)
      .then((cache) => cache.match(request))
      .then((cached) => {
        if (cached) return cached;
        return fetch(request).then(async (response) => {
          if (response.ok) {
            await caches.open(CACHE_NAME).then((cache) => cache.put(request, response.clone()));
          }
          return response;
        });
      })
  );
});
