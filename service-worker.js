'use strict';

const CACHE_NAME = 'learnbuild-offline-v1';
const CACHE_PREFIX = 'learnbuild-offline-';
const APP_SHELL = [
  './',
  './index.html',
  './styles.css',
  './offline-auth.js',
  './study-notes.js',
  './course-catalog.js',
  './app.js',
  './images/html-css-foundations.svg',
  './images/javascript-for-beginners.svg',
  './images/python-problem-solving.svg',
  './images/data-thinking-python.svg',
  './images/designing-for-the-web.svg',
  './images/ai-concepts-clearly.svg',
];
const APP_PATHS = new Set(APP_SHELL.map((asset) => new URL(asset, self.registration.scope).pathname));

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll(APP_SHELL);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const cacheNames = await caches.keys();
    await Promise.all(cacheNames
      .filter((name) => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME)
      .map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || !APP_PATHS.has(url.pathname)) return;

  event.respondWith((async () => {
    try {
      const response = await fetch(request);
      if (response.ok) {
        try {
          const cache = await caches.open(CACHE_NAME);
          await cache.put(request, response.clone());
        } catch (error) {
          console.error('LearnBuild could not update its offline cache.', error);
        }
      }
      return response;
    } catch (error) {
      const cachedResponse = await caches.match(request);
      if (cachedResponse) return cachedResponse;
      throw error;
    }
  })());
});
