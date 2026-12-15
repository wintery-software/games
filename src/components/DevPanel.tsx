import { memo, useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react'

import { changeChips, readChips, resetClaims, useAccount } from '@/components/account'
import { CLAIMS } from '@/cards/blackjack/net'
import { chipsTyped } from '@/cards/money'
import { fpsShown, setFpsShown } from '@/shared/devFps'
import type { DevConfig, Tunable } from '@/shared/tunable'

// The dev server's panel, the same for every game (GameBase puts it up): the settings every game shares and
// the game's own (see tunable.ts), each changing the picture as it is moved; saved into their files in
// src/settings, or put back to the defaults there; and the game's own actions. Never on the built site.

type Values = Record<string, Record<string, number>>
type Point = { x: number; y: number }

// Where the panel was left on this device, once it has been dragged; until then it keeps its place under the
// game bar on the right.
const STORAGE_KEY = 'games:dev-panel'
/** How far a press must move before it is a drag rather than a tap that opens or closes the panel. */
const DRAG_PX = 4
/** The gap kept between the panel and the edges of the screen (and its notch and home bar). */
const EDGE_PX = 8

/** Where a panel that has been moved is: wherever it is left, open, it ends above the bottom of the screen and scrolls within. */
const place = (p: Point) => ({ left: `${p.x}px`, top: `${p.y}px`, right: 'auto', maxHeight: `calc(100dvh - ${p.y}px - env(safe-area-inset-bottom) - ${EDGE_PX}px)` })

const stored = (): Point | null => {
  try {
    const p = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as Partial<Point> | null
    return p && Number.isFinite(p.x) && Number.isFinite(p.y) ? { x: p.x!, y: p.y! } : null
  } catch {
    return null
  }
}

/** The safe-area insets, which only CSS can read: measured off a probe padded by them. */
const insets = () => {
  const probe = document.createElement('div')
  probe.style.cssText =
    'position:fixed;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)'
  document.body.append(probe)
  const s = getComputedStyle(probe)
  const px = (v: string) => parseFloat(v) || 0
  const r = { top: px(s.paddingTop), right: px(s.paddingRight), bottom: px(s.paddingBottom), left: px(s.paddingLeft) }
  probe.remove()
  return r
}

const read = (tunables: Tunable[]): Values => Object.fromEntries(tunables.map((t) => [t.name, { ...t.values }]))

/** The same settings and actions, in a config made afresh (GameBase makes one each time it draws). */
const sameConfig = (a: DevConfig, b: DevConfig) => {
  const same = <T,>(x: T[] = [], y: T[] = []) => x.length === y.length && x.every((v, i) => v === y[i])
  return same(a.tunables, b.tunables) && same(a.actions, b.actions)
}

// Drawn again only when its own settings or actions change: not with every change of the game under it.
export default memo(DevPanel, (a, b) => sameConfig(a.config, b.config))

function DevPanel({ config }: { config: DevConfig }) {
  const { tunables, actions = [] } = config
  const [open, setOpen] = useState(false)
  const [values, setValues] = useState(() => read(tunables))
  const [, setSaved] = useState(0)
  const [status, setStatus] = useState('')
  const [fps, setFps] = useState(fpsShown)
  const { user } = useAccount()
  const [amount, setAmount] = useState('')
  const [chipsStatus, setChipsStatus] = useState('')
  const [changing, setChanging] = useState(false)
  /** The fewest chips the game being played needs: none goes below it (worker/seats.ts, DevChips). */
  const [floor, setFloor] = useState(0)
  const [pos, setPos] = useState<Point | null>(null)
  const panel = useRef<HTMLDivElement>(null)
  const header = useRef<HTMLButtonElement>(null)
  const drag = useRef<{ id: number; from: Point; start: Point; moved: boolean; insets: ReturnType<typeof insets>; at?: Point } | null>(null)
  // Set by a drag so the click that ends it does not also open or close the panel; cleared by the next press.
  const dragged = useRef(false)

  /** The point moved as little as needed to keep the whole header on screen, clear of the notch and home bar. */
  const clamp = (p: Point, inset = insets()): Point => {
    const w = panel.current?.offsetWidth ?? 0
    const h = header.current?.offsetHeight ?? 0
    const x = Math.min(Math.max(p.x, inset.left + EDGE_PX), innerWidth - inset.right - EDGE_PX - w)
    const y = Math.min(Math.max(p.y, inset.top + EDGE_PX), innerHeight - inset.bottom - EDGE_PX - h)
    return { x: Math.max(x, inset.left), y: Math.max(y, inset.top) }
  }
  const keep = (p: Point | null) => (p ? clamp(p) : null)

  // Read before the first paint, so a panel that was moved does not first flash in its old place.
  useLayoutEffect(() => setPos(keep(stored())), [])
  // A turned phone or a narrower window must not leave the header out of reach.
  useEffect(() => {
    const fit = () => setPos(keep)
    addEventListener('resize', fit)
    addEventListener('orientationchange', fit)
    return () => {
      removeEventListener('resize', fit)
      removeEventListener('orientationchange', fit)
    }
  }, [])
  useLayoutEffect(() => setPos(keep), [open])
  // The chips where they are now (at a table, the seat's), and the fewest the game being played needs, each time the
  // panel opens.
  useEffect(() => {
    if (open) void readChips().then((f) => f !== null && setFloor(f))
  }, [open])

  /** The number typed: a whole number of chips, 0 or more, in thousands, millions or billions too (5K, 2.5M, 10B); null for anything else. */
  const typed = chipsTyped(amount)
  const change = async (c: { set: number } | { add: number }) => {
    setChanging(true)
    setChipsStatus('')
    const f = await changeChips(c)
    setChanging(false)
    if (f !== null) setFloor(f)
    setChipsStatus(f !== null ? '' : '修改失败')
  }

  const press = (e: PointerEvent<HTMLButtonElement>) => {
    dragged.current = false
    if (e.button !== 0 || !panel.current) return
    const r = panel.current.getBoundingClientRect()
    drag.current = { id: e.pointerId, from: { x: e.clientX, y: e.clientY }, start: { x: r.left, y: r.top }, moved: false, insets: insets() }
    // Captured from the press, so a quick move that leaves the header in one step still drags it.
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const move = (e: PointerEvent<HTMLButtonElement>) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    const dx = e.clientX - d.from.x
    const dy = e.clientY - d.from.y
    if (!d.moved && Math.hypot(dx, dy) < DRAG_PX) return
    d.moved = dragged.current = true
    // Moved by its style alone, not drawn again by React each move: its place is kept once it is let go.
    const p = (d.at = clamp({ x: d.start.x + dx, y: d.start.y + dy }, d.insets))
    const el = panel.current
    if (el) Object.assign(el.style, place(p))
  }
  // Its place kept, and saved, once, when the panel is let go.
  const release = (e: PointerEvent<HTMLButtonElement>) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    drag.current = null
    if (!d.moved || !d.at) return
    const p = { x: Math.round(d.at.x), y: Math.round(d.at.y) }
    setPos(p)
    localStorage.setItem(STORAGE_KEY, JSON.stringify(p))
  }

  const set = (t: Tunable, k: string, v: number) => {
    t.set(k, v)
    setValues((was) => ({ ...was, [t.name]: { ...was[t.name], [k]: v } }))
  }
  const keys = (t: Tunable) => Object.keys(t.knobs)
  const unsaved = tunables.flatMap((t) => keys(t).filter((k) => values[t.name][k] !== t.saved[k]).map((k) => `${t.name}.${k}`))
  const offDefault = tunables.some((t) => keys(t).some((k) => t.saved[k] !== t.defaults[k] || values[t.name][k] !== t.defaults[k]))

  const save = async (which: Tunable[]) => {
    setStatus('正在保存…')
    try {
      for (const t of which) await t.save()
      setSaved((n) => n + 1)
      setStatus('已保存')
    } catch (e) {
      setStatus(`保存失败：${e instanceof Error ? e.message : String(e)}`)
    }
  }
  const reset = () => {
    for (const t of tunables) for (const k of keys(t)) if (t.values[k] !== t.defaults[k]) t.set(k, t.defaults[k])
    setValues(read(tunables))
    void save(tunables)
  }
  /** As many decimals as the knob's step has. */
  const shown = (step: number, v: number) => {
    const s = String(step)
    return v.toFixed(s.includes('e-') ? Number(s.split('e-')[1]) : s.includes('.') ? s.split('.')[1].length : 0)
  }
  const button = 'rounded-md bg-slate-800 px-2 py-1 hover:bg-slate-700 disabled:opacity-40'

  return (
    <div
      ref={panel}
      // As cheap to draw over the 3D scene as it can be: opaque, with no blur, shadow or transition, and contained, so
      // that what changes in it is drawn again alone.
      className={`fixed z-[60] flex w-[min(300px,calc(100vw-16px))] flex-col rounded-xl bg-slate-950 text-[12px] text-slate-200 [contain:layout_paint] ${pos ? '' : 'top-[calc(env(safe-area-inset-top)+64px)] right-2'}`}
      style={pos ? place(pos) : { maxHeight: `calc(100dvh - env(safe-area-inset-top) - 64px - env(safe-area-inset-bottom) - ${EDGE_PX}px)` }}
      // The game's keys (arrows nudge the aim) stay off while a slider has them.
      onKeyDown={(e) => e.stopPropagation()}
      onKeyUp={(e) => e.stopPropagation()}
    >
      {/* The header is the handle: a tap opens or closes the panel, a drag moves it. touch-action keeps iOS from
          scrolling or zooming the page under the finger. */}
      <button
        ref={header}
        type="button"
        className="flex w-full shrink-0 cursor-grab touch-none items-center justify-between px-3 py-2 font-medium select-none active:cursor-grabbing"
        onPointerDown={press}
        onPointerMove={move}
        onPointerUp={release}
        onPointerCancel={release}
        onClick={() => {
          if (dragged.current) dragged.current = false
          else setOpen(!open)
        }}
      >
        <span>开发者面板{unsaved.length ? ` · 未保存 ${unsaved.length} 项` : ''}</span>
        <span>{open ? '收起' : '展开'}</span>
      </button>
      {open && (
        <div className="max-h-[70vh] min-h-0 overflow-y-auto px-3 pb-3">
          {user && (
            <section className="mb-3">
              <h2 className="mb-1 flex justify-between font-medium text-slate-100">
                <span>
                  账号 <span className="font-normal text-slate-500">{user.name}</span>
                </span>
                <span className="font-normal tabular-nums">筹码 {user.chips.toLocaleString('zh-CN')}</span>
              </h2>
              <div className="flex items-center gap-2 [&>button]:whitespace-nowrap">
                {/* 16 px: smaller, iOS zooms the page in to type in it. */}
                <input
                  type="text"
                  inputMode="text"
                  autoCapitalize="characters"
                  autoCorrect="off"
                  spellCheck={false}
                  aria-label="筹码数"
                  className="w-0 min-w-0 flex-1 rounded-md bg-slate-800 px-2 py-0.5 text-[16px] tabular-nums outline-none focus:ring-1 focus:ring-sky-400"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                />
                {floor > 0 && <span className="whitespace-nowrap text-slate-400 tabular-nums">最低 {floor.toLocaleString('zh-CN')}</span>}
                <button type="button" className={button} disabled={typed === null || changing} onClick={() => void change({ add: typed! })}>
                  增加
                </button>
                <button type="button" className={button} disabled={typed === null || changing} onClick={() => void change({ add: -typed! })}>
                  减少
                </button>
                <button type="button" className={button} disabled={typed === null || changing} onClick={() => void change({ set: typed! })}>
                  设为
                </button>
              </div>
              <div className="mt-2 flex items-center justify-between gap-2">
                <span className="tabular-nums">
                  已领取 {user.claims}/{CLAIMS} 次
                </span>
                <button
                  type="button"
                  className={button}
                  disabled={!user.claims || changing}
                  onClick={async () => {
                    setChanging(true)
                    setChipsStatus((await resetClaims()) ? '' : '重置失败')
                    setChanging(false)
                  }}
                >
                  重置领取次数
                </button>
              </div>
              {chipsStatus && <p className="mt-1 text-slate-400">{chipsStatus}</p>}
            </section>
          )}
          <div className="mb-2 flex flex-wrap items-center gap-2 [&>button]:whitespace-nowrap">
            <button type="button" className={button} disabled={!unsaved.length} title="写入 src/settings 中的 JSON 文件" onClick={() => void save(tunables.filter((t) => keys(t).some((k) => values[t.name][k] !== t.saved[k])))}>
              保存
            </button>
            <button type="button" className={button} disabled={!offDefault} title="全部改回代码中的默认值，并写入 JSON 文件" onClick={reset}>
              恢复默认值
            </button>
            {actions.map((a) => (
              <button key={a.label} type="button" className={button} title={a.title} onClick={a.run}>
                {a.label}
              </button>
            ))}
            {status && <span className="text-slate-400">{status}</span>}
          </div>
          <div className="mb-3 flex items-center justify-between">
            <span>帧率</span>
            <Switch
              on={fps}
              label="帧率"
              onChange={(on) => {
                setFpsShown(on)
                setFps(on)
              }}
            />
          </div>
          {tunables.map((t) => {
            const groups = [...new Set(keys(t).map((k) => t.knobs[k].group))]
            return (
              <section key={t.name} className="mb-3">
                <h2 className="mb-1 font-medium text-slate-100">
                  {t.title} <span className="font-normal text-slate-500">src/settings/{t.name}.json</span>
                </h2>
                {groups.map((group) => (
                  <fieldset key={group} className="mb-2">
                    <legend className="mb-1 text-[11px] tracking-wide text-slate-400">{group}</legend>
                    {keys(t)
                      .filter((k) => t.knobs[k].group === group)
                      .map((k) => {
                        const knob = t.knobs[k]
                        const v = values[t.name][k]
                        const off = v !== t.defaults[k]
                        const back = off && (
                          <button type="button" className="text-slate-400 hover:text-slate-100" title={`改回默认值 ${shown(knob.step, t.defaults[k])}`} onClick={() => set(t, k, t.defaults[k])}>
                            ↺
                          </button>
                        )
                        const name = (
                          <span className={off ? 'text-sky-300' : ''}>
                            {knob.label}
                            {v !== t.saved[k] ? ' •' : ''}
                          </span>
                        )
                        // An on/off setting: its name, and a switch at the right.
                        if (knob.switch)
                          return (
                            <div key={k} className="mb-1 flex items-center justify-between">
                              {name}
                              <span className="flex items-center gap-2">
                                {back}
                                <Switch on={v === 1} label={knob.label} onChange={(on) => set(t, k, on ? 1 : 0)} />
                              </span>
                            </div>
                          )
                        return (
                          <label key={k} className="mb-1 block">
                            <span className="flex justify-between">
                              {name}
                              <span className="flex gap-2 tabular-nums">
                                {shown(knob.step, v)}
                                {back}
                              </span>
                            </span>
                            <input type="range" className="w-full accent-sky-300" min={knob.min} max={knob.max} step={knob.step} value={v} onChange={(e) => set(t, k, Number(e.target.value))} />
                          </label>
                        )
                      })}
                  </fieldset>
                ))}
              </section>
            )
          })}
        </div>
      )}
    </div>
  )
}

/** An on/off setting: a plain switch, drawn by hand as the rest of the panel is (no motion: it costs nothing to draw). */
function Switch({ on, label, onChange }: { on: boolean; label: string; onChange: (on: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} className={`relative h-4 w-7 shrink-0 rounded-full ${on ? 'bg-sky-400' : 'bg-slate-700'}`} onClick={() => onChange(!on)}>
      <span className={`absolute top-0.5 size-3 rounded-full bg-white ${on ? 'left-3.5' : 'left-0.5'}`} />
    </button>
  )
}
