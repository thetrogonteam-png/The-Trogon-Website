// The Trogon service worker: offline reading of recently opened pages + push notifications.
const CACHE = 'trogon-v1';
const OFFLINE = '/offline.html';
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll([OFFLINE, '/brand/logo.png', '/brand/mark.png']))); self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))); self.clients.claim(); });
self.addEventListener('fetch', e => {
  const r = e.request; const url = new URL(r.url);
  if (r.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/admin') || url.pathname.startsWith('/api/') || url.pathname.startsWith('/_next/data')) return;
  if (r.mode === 'navigate') {
    // Network first; keep a copy of articles so they can be read offline.
    e.respondWith(fetch(r).then(res => {
      if (res.ok && (url.pathname.startsWith('/a/') || url.pathname === '/')) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(r, copy)); }
      return res;
    }).catch(() => caches.match(r).then(m => m || caches.match(OFFLINE))));
    return;
  }
  if (url.pathname.startsWith('/_next/static/') || url.pathname.startsWith('/media/') || url.pathname.startsWith('/brand/')) {
    e.respondWith(caches.match(r).then(m => m || fetch(r).then(res => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(r, copy)); } return res; })));
  }
});
self.addEventListener('push', e => {
  let d = {}; try { d = e.data.json(); } catch {}
  e.waitUntil(self.registration.showNotification(d.title || 'The Trogon', { body: d.body || '', icon: '/brand/icon-192.png', badge: '/brand/icon-192.png', data: { url: d.url || '/' } }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = e.notification.data?.url || '/';
  e.waitUntil(clients.matchAll({ type: 'window' }).then(ws => { const w = ws.find(x => 'focus' in x); if (w) { w.navigate(url); return w.focus(); } return clients.openWindow(url); }));
});
