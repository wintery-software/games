// The loading screen (Layout.astro's #boot) covers the page from its first paint until its first
// screen is ready to be seen whole: its scenes drawn and its fonts in (App.tsx says when, here).

declare global {
  interface Window {
    __booted?: boolean
  }
}

/** The first screen is ready: the loading screen goes. Said once. */
export function booted() {
  if (window.__booted) return
  window.__booted = true
  performance.mark('booted')
  dispatchEvent(new Event('booted'))
}

/**
 * Every font the site writes in, every weight it uses, loaded: no word is drawn first in another font
 * and changed. (The Chinese face holds just the site's own characters, Layout.astro, so it is small.)
 */
export function fontsReady() {
  const faces = [...['400', '500', '600'].flatMap((w) => [`${w} 16px Geist`, `${w} 16px "Noto Sans SC"`]), '400 16px "Geist Mono"', '700 16px Inter']
  // İş: the glass measures its text by these (liquid-glass/dom-snapshot.ts), in a file of their own.
  return Promise.all(faces.map((f) => document.fonts.load(f, 'Aa0İş中').catch(() => []))).then(() => document.fonts.ready)
}
