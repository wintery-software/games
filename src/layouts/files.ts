// A file of the site's, fetched once and kept: asked for early, in the background (components/preload.ts),
// it is there at once when it is wanted (a game's first sound).

const kept = new Map<string, Promise<ArrayBuffer>>()

/** The bytes of `url`: a copy each time (decoding a sound takes the one it is given). */
export function bytes(url: string): Promise<ArrayBuffer> {
  let p = kept.get(url)
  if (!p) {
    p = fetch(url).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(url))))
    kept.set(url, p)
    p.catch(() => kept.delete(url))
  }
  return p.then((b) => b.slice(0))
}
