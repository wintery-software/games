// What a report of a problem carries besides the player's words (src/shared/report.ts): gathered in the browser
// when it is sent. How smoothly the page drew, how the player has been playing and the page's last errors are
// watched while a game is shown (`watchGame`, GameBase), so that they tell of the game, not of the report's dialog.

import { glassOn } from '@/components/look'
import { isLandscapePhone } from '@/components/layout'
import { settingsNow } from '@/components/useSettings'
import { GLASS_RENDERER } from '@/config/app'
import type { Frames, ReportFacts } from '@/shared/report'

/** The frames counted: those of the last FRAMES_OVER_MS. A gap longer than FRAME_GAP_MS is the page out of sight, not a frame. */
const FRAMES_OVER_MS = 10_000
const FRAME_GAP_MS = 1000
/** How many of the page's errors are kept, and how long each may be. */
const ERRORS_KEPT = 10
const ERROR_CHARS = 300

let frameTimes: number[] = []
let raf = 0
let watchers = 0
const errors: ReportFacts['errors'] = []
/** The ways the player has played since the game was shown: a finger, a mouse or pen, keys, a gamepad. */
const inputs = new Set<string>()
let lastInput: string | null = null

function onFrame(t: number) {
  frameTimes.push(t)
  const since = t - FRAMES_OVER_MS
  if (frameTimes[0] < since) frameTimes = frameTimes.filter((x) => x >= since)
  raf = requestAnimationFrame(onFrame)
}

function onPointer(e: PointerEvent) {
  lastInput = e.pointerType || 'mouse'
  inputs.add(lastInput)
}

function onKey(e: KeyboardEvent) {
  if (!e.isTrusted) return
  lastInput = 'keyboard'
  inputs.add(lastInput)
}

function onGamepad() {
  inputs.add('gamepad')
}

function keepError(message: string) {
  errors.push({ message: message.slice(0, ERROR_CHARS), atMs: Math.round(performance.now()) })
  if (errors.length > ERRORS_KEPT) errors.shift()
}

const onError = (e: ErrorEvent) => keepError(`${e.message}${e.filename ? ` (${e.filename.split('/').pop()}:${e.lineno})` : ''}`)
const onRejection = (e: PromiseRejectionEvent) => keepError(`unhandled: ${e.reason instanceof Error ? e.reason.message : String(e.reason)}`)

/** Watches the frames, the player's ways of playing and the page's errors while a game is shown; undone by what it returns. */
export function watchGame() {
  if (watchers++ === 0) {
    frameTimes = []
    inputs.clear()
    lastInput = null
    raf = requestAnimationFrame(onFrame)
    addEventListener('pointerdown', onPointer, true)
    addEventListener('keydown', onKey, true)
    addEventListener('gamepadconnected', onGamepad)
    addEventListener('error', onError)
    addEventListener('unhandledrejection', onRejection)
  }
  return () => {
    if (--watchers > 0) return
    cancelAnimationFrame(raf)
    removeEventListener('pointerdown', onPointer, true)
    removeEventListener('keydown', onKey, true)
    removeEventListener('gamepadconnected', onGamepad)
    removeEventListener('error', onError)
    removeEventListener('unhandledrejection', onRejection)
  }
}

/** The pictures drawn a second, over the last second; null before there are two. */
export function fpsNow(): number | null {
  const last = frameTimes.length - 1
  let i = last
  while (i > 0 && frameTimes[last] - frameTimes[i - 1] <= 1000) i--
  return i < last ? ((last - i) * 1000) / (frameTimes[last] - frameTimes[i]) : null
}

const quantile = (sorted: number[], q: number) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))]
const tenth = (ms: number) => Math.round(ms * 10) / 10

/** How smoothly the page drew over the last FRAMES_OVER_MS; null before it has drawn twice. */
export function framesNow(): Frames | null {
  const gaps: number[] = []
  for (let i = 1; i < frameTimes.length; i++) {
    const gap = frameTimes[i] - frameTimes[i - 1]
    if (gap < FRAME_GAP_MS) gaps.push(gap)
  }
  if (!gaps.length) return null
  const sorted = [...gaps].sort((a, b) => a - b)
  return {
    count: gaps.length,
    overMs: Math.round(gaps.reduce((a, b) => a + b, 0)),
    medianMs: tenth(quantile(sorted, 0.5)),
    p95Ms: tenth(quantile(sorted, 0.95)),
    worstMs: tenth(sorted[sorted.length - 1]),
    over50Ms: gaps.filter((g) => g > 50).length,
  }
}

/** The graphics card the page draws on, as WebGL names it; null where it will not say. */
function gpu() {
  try {
    const gl = document.createElement('canvas').getContext('webgl')
    if (!gl) return null
    const info = gl.getExtension('WEBGL_debug_renderer_info')
    const name = info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)
    gl.getExtension('WEBGL_lose_context')?.loseContext()
    return typeof name === 'string' ? name : null
  } catch {
    return null
  }
}

type UaData = { platform?: string; mobile?: boolean; getHighEntropyValues?: (hints: string[]) => Promise<Record<string, unknown>> }

/** The device: its system and browser, screen, ways of input, and what it has to draw with. */
async function device() {
  const nav = navigator as Navigator & { userAgentData?: UaData; deviceMemory?: number; connection?: { effectiveType?: string; rtt?: number; downlink?: number; saveData?: boolean } }
  const more = await nav.userAgentData?.getHighEntropyValues?.(['model', 'platformVersion', 'fullVersionList']).catch(() => null)
  const gamepads = (navigator.getGamepads?.() ?? []).filter((g): g is Gamepad => !!g).map((g) => g.id)
  return {
    userAgent: navigator.userAgent,
    platform: nav.userAgentData?.platform ?? navigator.platform,
    mobile: nav.userAgentData?.mobile ?? null,
    model: (more?.model as string | undefined) || null,
    platformVersion: (more?.platformVersion as string | undefined) ?? null,
    browsers: (more?.fullVersionList as { brand: string; version: string }[] | undefined)?.map((b) => `${b.brand} ${b.version}`) ?? null,
    screen: { w: screen.width, h: screen.height, dpr: devicePixelRatio },
    viewport: { w: innerWidth, h: innerHeight },
    orientation: screen.orientation?.type ?? null,
    isLandscapePhone: isLandscapePhone(),
    isInstalled: matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true,
    touchPoints: navigator.maxTouchPoints,
    pointer: matchMedia('(pointer: coarse)').matches ? 'coarse' : 'fine',
    canHover: matchMedia('(hover: hover)').matches,
    inputs: [...inputs],
    lastInput,
    gamepads,
    cores: navigator.hardwareConcurrency ?? null,
    memoryGb: nav.deviceMemory ?? null,
    gpu: gpu(),
    network: nav.connection ? { type: nav.connection.effectiveType ?? null, rttMs: nav.connection.rtt ?? null, downlinkMbps: nav.connection.downlink ?? null, saveData: nav.connection.saveData ?? null } : null,
    isOnline: navigator.onLine,
    language: navigator.language,
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
    darkScheme: matchMedia('(prefers-color-scheme: dark)').matches,
  }
}

/**
 * Everything a report carries but the player's words: `game` (the screen, the room, and what the game says of
 * where the player is) and `frames` as they were when the player asked to report (taken before the dialog opened);
 * the device, settings and errors now.
 */
export async function reportFacts(game: Record<string, unknown>, frames: Frames | null): Promise<ReportFacts> {
  const { look: _, ...settings } = settingsNow()
  return {
    game,
    device: await device(),
    settings: { ...settings, look: glassOn() ? 'glass' : 'plain', lookChosen: settingsNow().look, glassRenderer: GLASS_RENDERER },
    frames,
    errors: [...errors],
  }
}
