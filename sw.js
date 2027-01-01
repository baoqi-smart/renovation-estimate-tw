'use strict';
// Scope the application shell to this installation, including on shared GitHub Pages origins.
const base = self.registration.scope;
const prefix = 'prism-build:' + base + ':';
const version = prefix + 'v3.0';
const files = ['./', './index.html', './live.html', './live.js', './prices/snapshot.js', './manifest.webmanifest', './icon-192.png', './icon-512.png', './apple-touch-icon.png','./basket.html','./playbook.html','./switch.html','./auction.html','./market.html','./origin.html','./quantities.html','./review.html'];
const urls = files.map(file => new URL(file, base).href);
const allowed = new Set(urls);
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(version);
    await cache.addAll(urls.map(url => new Request(url, { cache: 'reload', redirect: 'error' })));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k.startsWith(prefix) && k !== version).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const request = event.request;
  const normalized=new URL(request.url);
  normalized.hash='';
  if(normalized.pathname===new URL('live.html',base).pathname)normalized.search='';
  const cacheKey=normalized.href;
  if (request.method !== 'GET' || !allowed.has(cacheKey) || request.headers.has('range') || request.headers.has('authorization')) return;
  const online = fetch(request, {cache:'no-cache'});
  const html = cacheKey === urls[0] || cacheKey === urls[1];
  event.waitUntil(online.then(async response => {
    if (response.status !== 200 || response.redirected || response.type !== 'basic' ||
        /no-store|private/i.test(response.headers.get('cache-control') || '')) return;
    // Clone while the network response body is still unused.
    const updates = (html ? urls.slice(0,2) : [cacheKey]).map(url => [url,response.clone()]);
    const cache = await caches.open(version);
    await Promise.all(updates.map(([url,body]) => cache.put(url,body)));
  }).catch(() => {}));
  event.respondWith((async () => {
    let response;
    try {
      response = await online;
      if (response.status < 500) return response;
    } catch { /* Network is unavailable. */ }
    try {
      const cached = await (await caches.open(version)).match(cacheKey);
      if (cached) return cached;
    } catch { /* Cache storage can be unavailable in private browsing. */ }
    return response || Response.error();
  })());
});
