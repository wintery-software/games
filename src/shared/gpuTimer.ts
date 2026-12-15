// Development only (`?passes` in the address): how long the GPU takes over each of the camera's passes
// and the shadows, measured with the GPU's own clock (EXT_disjoint_timer_query_webgl2). Every second it
// logs the mean ms of each over the pictures drawn, and keeps them in window.__passes. Not in the site's build (see devTools.ts).

import type * as THREE from 'three'

import { DEV_PANEL_ENABLED } from './devTools'

type Timed = { label: string; query: WebGLQuery }

export const PASSES = DEV_PANEL_ENABLED && typeof location !== 'undefined' && new URLSearchParams(location.search).has('passes')

/** Times `fn` and what it calls under `label` (nested timings are taken out of their parent's). */
export type Time = <T>(label: string, fn: () => T) => T

export function gpuTimer(renderer: THREE.WebGLRenderer): Time | null {
  const gl = renderer.getContext() as WebGL2RenderingContext
  const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2')
  if (!ext) {
    console.warn('[passes] no EXT_disjoint_timer_query_webgl2')
    return null
  }
  const pending: Timed[] = []
  const sums = new Map<string, number>()
  /** Since the page opened: each label's ms, and how many times it was measured (window.__passTotals). */
  const totals: Record<string, [number, number]> = {}
  ;(window as unknown as { __passTotals: unknown }).__passTotals = totals
  let frames = 0
  let since = performance.now()
  const stack: string[] = []
  let open: Timed | null = null
  const begin = (label: string) => {
    const query = gl.createQuery()!
    gl.beginQuery(ext.TIME_ELAPSED_EXT, query)
    open = { label, query }
  }
  const end = () => {
    if (!open) return
    gl.endQuery(ext.TIME_ELAPSED_EXT)
    pending.push(open)
    open = null
  }
  const collect = () => {
    if (gl.getParameter(ext.GPU_DISJOINT_EXT)) {
      for (const t of pending) gl.deleteQuery(t.query)
      pending.length = 0
      return
    }
    while (pending.length && gl.getQueryParameter(pending[0].query, gl.QUERY_RESULT_AVAILABLE)) {
      const t = pending.shift()!
      const ms = gl.getQueryParameter(t.query, gl.QUERY_RESULT) / 1e6
      sums.set(t.label, (sums.get(t.label) ?? 0) + ms)
      const all = (totals[t.label] ??= [0, 0])
      all[0] += ms
      all[1]++
      gl.deleteQuery(t.query)
    }
  }
  return (label, fn) => {
    // Only what a picture made again takes (not the grain's frames between them, nor what no picture asked for),
    // and the glass over it, drawn once the frame is over.
    if (!stack.length && label !== 'frame' && label !== 'glass') return fn()
    const outer = stack.length === 0
    if (outer) {
      collect()
      if (label === 'frame') frames++
      const now = performance.now()
      if (now - since > 1000 && frames) {
        const out: Record<string, number> = {}
        let total = 0
        for (const [k, v] of sums) {
          out[k] = +(v / frames).toFixed(3)
          total += v / frames
        }
        out.total = +total.toFixed(3)
        ;(window as unknown as { __passes: unknown }).__passes = out
        console.log('[passes] ms per picture', JSON.stringify(out))
        sums.clear()
        frames = 0
        since = now
      }
    }
    end()
    stack.push(label)
    begin(label)
    try {
      return fn()
    } finally {
      end()
      stack.pop()
      if (stack.length) begin(stack[stack.length - 1])
    }
  }
}
