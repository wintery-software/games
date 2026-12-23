// The app's own settings (app.json), read and checked once.
//
// `glassRenderer`: who draws the glass of a control over a game's 3D scene.
//   "default": the kit (src/components/liquid-glass), as it always has.
//   "3d": the scene's own renderer draws it, inside its picture (src/shared/glass3d.ts).
//
// `protocol`: the number of the language the pages and the server speak (the online rooms' and Weat's messages). One more
// whenever a page of before would no longer be understood, or would not understand: such a page is let in no more
// (worker/index.ts), and refreshes at once (src/shared/newVersion.ts). For any other change it stays as it is.
//
// On a dev build `?glass=default` (or `?glass=kit`) or `?glass=3d` overrides it for the tab (kept while it is open).

import app from './app.json'
import { DEV_PANEL_ENABLED } from '@/shared/devTools'

export const GLASS_RENDERERS = ['default', '3d'] as const
export type GlassRenderer = (typeof GLASS_RENDERERS)[number]

export type AppConfig = { glassRenderer: GlassRenderer; protocol: number }

const isRenderer = (v: unknown): v is GlassRenderer => (GLASS_RENDERERS as readonly unknown[]).includes(v)

function check(c: { glassRenderer?: unknown; protocol?: unknown }): AppConfig {
  if (!isRenderer(c.glassRenderer)) throw new Error(`app.json: glassRenderer must be one of ${GLASS_RENDERERS.join(', ')}`)
  if (!Number.isInteger(c.protocol) || (c.protocol as number) < 1) throw new Error('app.json: protocol must be a whole number from 1')
  return { glassRenderer: c.glassRenderer, protocol: c.protocol as number }
}

export const APP: AppConfig = check(app)

const KEY = 'glass-renderer'

function chosen(): GlassRenderer {
  if (!DEV_PANEL_ENABLED || typeof location === 'undefined') return APP.glassRenderer
  const q = new URLSearchParams(location.search).get('glass')
  const asked = q === 'kit' ? 'default' : q
  try {
    if (isRenderer(asked)) sessionStorage.setItem(KEY, asked)
    const kept = sessionStorage.getItem(KEY)
    if (isRenderer(kept)) return kept
  } catch {
    if (isRenderer(asked)) return asked
  }
  return APP.glassRenderer
}

/** The glass renderer this page uses. */
export const GLASS_RENDERER: GlassRenderer = chosen()
