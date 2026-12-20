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

/**
 * The Chinese fonts old games were laid out in, each by all its names. In them every printable ASCII character (a
 * letter, a digit, a space) is half a Chinese character wide; in the fonts a phone draws in their place a space is
 * about a quarter, so a line falls short of the boxes and buttons drawn around its words.
 */
const HALF_WIDTH_FAMILIES = [
  ['宋体', 'SimSun'],
  ['新宋体', 'NSimSun'],
  ['黑体', 'SimHei'],
  ['楷体', '楷体_GB2312', 'KaiTi', 'KaiTi_GB2312'],
  ['仿宋', '仿宋_GB2312', 'FangSong', 'FangSong_GB2312'],
  ['隶书', 'LiSu'],
  ['幼圆', 'YouYuan'],
]

/** Printable ASCII, half a Chinese character wide (public/fonts, cut from Noto Sans Mono CJK SC). */
const HALF_WIDTH_FILES = [
  { weight: 'normal', url: '/fonts/half-width-regular.woff2' },
  { weight: 'bold', url: '/fonts/half-width-bold.woff2' },
]

const ASCII_RANGE = 'U+0020-007E'

/**
 * Gives the fonts of `HALF_WIDTH_FAMILIES` their ASCII at its own width, before Ruffle measures any text in them (the
 * browser draws a game's device text, `deviceFontRenderer`, and only with fonts already loaded). Their Chinese stays
 * the computer's: the font itself where it has it, else its own fallback.
 */
async function addHalfWidthFonts() {
  const files = await Promise.all(
    HALF_WIDTH_FILES.map(async (file) => ({ ...file, data: await (await fetch(file.url)).arrayBuffer() })),
  )
  const faces = HALF_WIDTH_FAMILIES.flatMap((names) =>
    names.flatMap((family) => [
      new FontFace(family, names.map((name) => `local("${name}")`).join(', ')),
      ...files.map((file) => new FontFace(family, file.data, { weight: file.weight, unicodeRange: ASCII_RANGE })),
    ]),
  )
  // Added in order: a later face is the first asked for the characters it has.
  const loaded = await Promise.all(faces.map((face) => face.load().then(() => face, () => null)))
  for (const face of loaded) if (face) document.fonts.add(face)
}

let loading: Promise<Ruffle> | null = null

/** Ruffle, its script fetched the first time. */
export function loadRuffle() {
  loading ??= new Promise<Ruffle>((resolve, reject) => {
    const fonts = addHalfWidthFonts().catch(() => {})
    window.RufflePlayer = { ...window.RufflePlayer, config: CONFIG }
    const script = document.createElement('script')
    script.src = `${RUFFLE_PATH}ruffle.js`
    script.onload = () => fonts.then(() => resolve(window.RufflePlayer!.newest!()))
    script.onerror = () => {
      loading = null
      script.remove()
      reject(new Error('Ruffle did not load'))
    }
    document.head.append(script)
  })
  return loading
}
