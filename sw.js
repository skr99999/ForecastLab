const assets = ["THIRD_PARTY_NOTICES.txt","assets/index-CmeRkOQW.js","assets/index-D_lA4Jtu.css","assets/manrope-latin-wght-normal-DJf-PKTH.woff2","icon-192.png","icon-512.png","index.html","manifest.webmanifest","mark.svg"]
const version = 'fce6fbe8ab7b3b5eabb0'
// assets and version are filled by scripts/offline.mjs
const base = self.registration.scope
const prefix = 'forecastlab-shell:' + base + ':'
const cacheName = prefix + version
const allowed = new Set(assets.map(name => new URL(name, base).href))
self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache =>
    cache.addAll([...allowed].map(url => new Request(url, { cache: 'reload' })))))
})
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith(prefix) && key !== cacheName) await caches.delete(key)
    }
    await self.clients.claim()
  })())
})
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return
  const url = new URL(event.request.url)
  url.search = ''
  url.hash = ''
  const key = url.href === base ? new URL('index.html', base).href : url.href
  if (!allowed.has(key)) return
  event.respondWith(caches.open(cacheName).then(async cache => (await cache.match(key)) || fetch(event.request)))
})
