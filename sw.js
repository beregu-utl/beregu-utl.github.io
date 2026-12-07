// Beregu: notifikasi HP dan cadangan tampilan saat tanpa sinyal
const CACHE = 'beregu-v65';
const SHELL = ['./', 'index.html', 'config.js', 'manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png'];
const CDN = ['cdn.jsdelivr.net', 'fonts.googleapis.com', 'fonts.gstatic.com', 'cdnjs.cloudflare.com'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).catch(() => {}).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Pustaka dan huruf dari CDN: pakai simpanan dulu, perbarui di belakang
  if (CDN.includes(url.hostname)) {
    e.respondWith(caches.open(CACHE).then(async (c) => {
      // v65 S2: request cors (skrip ber-integrity) tidak boleh dilayani/menyimpan respons opaque, karena SRI menolaknya
      const cors = req.mode === 'cors';
      let hit = await c.match(req);
      if (hit && cors && hit.type === 'opaque') hit = undefined;
      const net = fetch(req).then((res) => { if (res.ok || (!cors && res.type === 'opaque')) c.put(req, res.clone()); return res; }).catch(() => hit);
      return hit || net;
    }));
    return;
  }
  // Berkas aplikasi sendiri: ambil yang terbaru, kalau tanpa sinyal pakai simpanan
  if (url.origin === self.location.origin) {
    e.respondWith(fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
      return res;
    }).catch(async () => (await caches.match(req, { ignoreSearch: true })) || (await caches.match('index.html'))));
  }
  // Data Supabase tidak disimpan di sini; aplikasi memakai data terakhir yang tersimpan di HP
});

self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (err) { d = { judul: 'Beregu', isi: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(d.judul || 'Beregu', {
    body: d.isi || '',
    icon: 'icon.svg',
    tag: d.id || undefined,
    data: { tab: d.tab || 'kabar' }
  }));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const t = e.notification.data && e.notification.data.tab;
  const tab = t === 'atur' ? 'atur' : 'kabar';
  const url = new URL('index.html?tab=' + tab, self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    for (const c of list) { if ('focus' in c) { c.navigate(url); return c.focus(); } }
    return self.clients.openWindow(url);
  }));
});
