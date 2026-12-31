'use strict'
/* Bộ chạy nền: giữ sẵn app để mở khi mất mạng, gửi hàng chờ khi có mạng lại, hiện thông báo. */
const CACHE = 'app-__VERSION__'
importScripts('/store.js')
const FILES = ['/', '/currencies.js', '/bank-logos.js', '/app.js', '/app.css', '/store.js', '/lock.js', '/quick-entry.js', '/icons.svg', '/logo.svg', '/icon-192.png', '/icon-512.png', '/badge.png', '/manifest.webmanifest', '/core.wasm.gz']

addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => skipWaiting()))
})
addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => clients.claim()))
})
addEventListener('fetch', e => {
  const u = new URL(e.request.url)
  if (e.request.method !== 'GET' || u.origin !== location.origin || !FILES.includes(u.pathname)) return
  e.respondWith(caches.open(CACHE).then(c => c.match(u.pathname)).then(r => r || caches.match(u.pathname)).then(r => r || fetch(e.request)))
})
addEventListener('sync', e => { e.waitUntil(Store.lock('sync', () => Store.flush()).then(() => new BroadcastChannel('ledger').postMessage('changed'))) })

addEventListener('push', e => {
  let m = {}
  try { m = e.data.json() } catch { /* nội dung hỏng thì vẫn phải hiện gì đó */ }
  e.waitUntil(registration.showNotification(m.title || 'Sổ chi tiêu', { body: m.body || '', tag: m.key || 'ledger', icon: '/icon-192.png', badge: '/badge.png', data: m.page || '' }))
})
addEventListener('notificationclick', e => {
  e.notification.close()
  const page = e.notification.data
  e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async all => {
    if (!all.length) return clients.openWindow(`/?open=${encodeURIComponent(page)}`)
    const w = await all[0].focus()
    w.postMessage({ open: page })
  }))
})
