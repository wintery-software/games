// The site as an app (manifest.webmanifest): what it has fetched is kept, so it opens fast and,
// once seen, without a network.
//
// - /_astro/ (built files, their names change with their contents): from the cache, else fetched and kept;
// - pages: from the network, so a new version is seen at once (never the browser's own kept copy, which an app opened
//   again on an iPhone is otherwise given without the network being asked); the kept copy when offline;
// - anycube's sounds: from the network, the kept copy when offline (a sound taken out is never heard again);
// - everything else of the site's (sounds, music, icons): the kept copy at once, fetched again behind it.
// The online game's /api is never touched, nor /version.json: which version there is now (src/shared/newVersion.ts, which
// also has the kept copies of what is not named for its contents fetched anew with a new version).

const CACHE = 'games-v1'

const isFresh = (url) => url.pathname.startsWith('/sounds/anycube/')

self.addEventListener('install', () => self.skipWaiting())

self.addEventListener('activate', (e) => {
  e.waitUntil(
    (async () => {
      for (const key of await caches.keys()) if (key !== CACHE) await caches.delete(key)
      const cache = await caches.open(CACHE)
      for (const req of await cache.keys()) if (isFresh(new URL(req.url))) await cache.delete(req)
      await self.clients.claim()
    })(),
  )
})

self.addEventListener('fetch', (e) => {
  const req = e.request
  const url = new URL(req.url)
  if (req.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/') || url.pathname === '/version.json' || req.headers.has('range')) return
  if (req.mode === 'navigate') e.respondWith(networkFirst(req))
  else if (url.pathname.startsWith('/_astro/')) e.respondWith(cacheFirst(req))
  else if (isFresh(url)) e.respondWith(fetch(req).then((res) => keep(req, res), async (err) => (await caches.match(req)) ?? Promise.reject(err)))
  else e.respondWith(staleWhileRevalidate(e, req))
})

async function keep(req, res) {
  if (res.ok && res.type === 'basic') await (await caches.open(CACHE)).put(req, res.clone())
  return res
}

async function networkFirst(req) {
  try {
    return await keep(req, await fetch(req.url, { cache: 'no-cache', credentials: 'same-origin', redirect: 'manual' }))
  } catch (err) {
    const kept = (await caches.match(req, { ignoreSearch: true })) ?? (await caches.match('/'))
    if (kept) return kept
    throw err
  }
}

async function cacheFirst(req) {
  return (await caches.match(req)) ?? keep(req, await fetch(req))
}

async function staleWhileRevalidate(e, req) {
  const kept = await caches.match(req)
  const fresh = fetch(req).then((res) => keep(req, res))
  if (kept) {
    e.waitUntil(fresh.catch(() => {}))
    return kept
  }
  return fresh
}
