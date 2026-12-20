import { version } from '@ruffle-rs/ruffle/package.json'

// Ruffle (ruffle.rs), the Flash player the Flash games run in: its script and WebAssembly served by the
// site itself (scripts/ruffle.mjs), fetched only when a Flash game is first opened.

/** Where the site serves Ruffle (as scripts/ruffle.mjs does). */
const RUFFLE_PATH = `/ruffle/${version}/`

/** The part of Ruffle's player API the games use (PlayerV1). */
export type RufflePlayer = {
  load: (options: Record<string, unknown>) => Promise<void>
  volume: number
  resume: () => void
  suspend: () => void
}

/** The <ruffle-player> element. */
export type RuffleElement = HTMLElement & { ruffle: () => RufflePlayer }

type Ruffle = { createPlayer: () => RuffleElement }

declare global {
  interface Window {
    RufflePlayer?: { config?: Record<string, unknown>; newest?: () => Ruffle }
  }
}

/**
 * How every Flash game is played: at once, with no Ruffle splash, menu or overlays of its own, the picture
 * kept whole in its box, nothing opened outside the page. Scripts may reach the page (allowScriptAccess): the
 * shell each game is played in (scripts/flash-shell.mjs) is reached through ExternalInterface. Text in the
 * computer's own fonts is drawn by the browser (`deviceFontRenderer`), whose fonts have Chinese: Ruffle's own have
 * none.
 */
const CONFIG = {
  publicPath: RUFFLE_PATH,
  polyfills: false,
  autoplay: 'on',
  unmuteOverlay: 'hidden',
  splashScreen: false,
  letterbox: 'on',
  contextMenu: 'off',
  showSwfDownload: false,
  warnOnUnsupportedContent: false,
  allowFullscreen: false,
  allowScriptAccess: true,
  openUrlMode: 'deny',
  allowNetworking: 'all',
  logLevel: 'error',
  deviceFontRenderer: 'canvas',
}

let loading: Promise<Ruffle> | null = null

/** Ruffle, its script fetched the first time. */
export function loadRuffle() {
  loading ??= new Promise<Ruffle>((resolve, reject) => {
    window.RufflePlayer = { ...window.RufflePlayer, config: CONFIG }
    const script = document.createElement('script')
    script.src = `${RUFFLE_PATH}ruffle.js`
    script.onload = () => resolve(window.RufflePlayer!.newest!())
    script.onerror = () => {
      loading = null
      script.remove()
      reject(new Error('Ruffle did not load'))
    }
    document.head.append(script)
  })
  return loading
}
