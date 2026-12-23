import { memo, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type PointerEvent } from 'react'
import { createPortal } from 'react-dom'
import { ChevronUp, RotateCcw, SquareTerminal } from 'lucide-react'

import { changeChips, readChips, resetClaims, useAccount } from '@/components/account'
import { CLAIMS } from '@/cards/chips'
import { chipsTyped } from '@/cards/money'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Separator } from '@/components/ui/separator'
import { Slider } from '@/components/ui/slider'
import { Switch } from '@/components/ui/switch'
import { devFps, fpsShown, setFpsShown } from '@/shared/devFps'
import type { DevConfig, Tunable } from '@/shared/tunable'

// The dev server's panel, the same for every game (GameBase puts it up), in shadcn/ui, as it is not a game's own
// screen: the settings every game shares and the game's own (see tunable.ts), each changing the picture as it is
// moved; saved into their files in src/settings, or put back to the defaults there; and the game's own actions and
// sections (Weat's: WeatDev.tsx).
// Never on the built site.

type Values = Record<string, Record<string, number>>
type Point = { x: number; y: number }

// Where the panel was left on this device, once it has been dragged; until then it keeps its place under the
// game bar on the right.
const STORAGE_KEY = 'games:dev-panel'
/** Where it is until it is dragged. */
const AT = '[--dev-top:calc(env(safe-area-inset-top)+64px)] right-2'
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
  const same = <T,>(x: readonly T[] = [], y: readonly T[] = []) => x.length === y.length && x.every((v, i) => v === y[i])
  return same(a.tunables, b.tunables) && same(a.actions, b.actions) && a.sections === b.sections && same(a.without, b.without)
}

// Drawn again only when its own settings or actions change: not with every change of the game under it.
// It is the page's own, not the game's: the pad's ground, which is the page's too, would lie over it (Pad.tsx).
export default memo(function OnPage(props: { config: DevConfig }) {
  const isInBrowser = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  )
  return isInBrowser && createPortal(<DevPanel {...props} />, document.body)
}, (a, b) => sameConfig(a.config, b.config))

function DevPanel({ config }: { config: DevConfig }) {
  const { tunables, actions = [], sections, without = [], at = AT } = config
  const [open, setOpen] = useState(false)
  const [values, setValues] = useState(() => read(tunables))
  const [, setSaved] = useState(0)
  const [status, setStatus] = useState('')
  const [fps, setFps] = useState(fpsShown)
  // Shown from the start if it was left on: a game whose picture goes through no `Post` (Weat, the Flash games) has nothing else to start it.
  useEffect(() => devFps(), [])
  const { user: account } = useAccount()
  const user = without.includes('chips') ? null : account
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
  // Open, it may have to move to be on the screen; shut, it is back where it was put.
  useLayoutEffect(() => setPos(keep(stored())), [open])
  // The chips where they are now (at a table, the seat's), and the fewest the game being played needs, each time the
  // panel opens.
  useEffect(() => {
    if (open && user) void readChips().then((f) => f !== null && setFloor(f))
  }, [open, !user])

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

  return (
    <div
      ref={panel}
      // shadcn/ui, dark: not a game's screen. Opaque, with no blur or shadow, and contained, so that what changes in it
      // is drawn again alone over the 3D scene.
      data-open={open || undefined}
      className={`shadcn dark fixed z-40 flex ${open ? 'w-[min(320px,calc(100vw-16px))]' : ''} flex-col rounded-xl border bg-card text-sm text-card-foreground [contain:layout_paint] ${pos ? '' : `top-(--dev-top) ${at}`}`}
      style={pos ? place(pos) : { maxHeight: `calc(100dvh - var(--dev-top) - env(safe-area-inset-bottom) - ${EDGE_PX}px)` }}
      // The game's keys (arrows nudge the aim) stay off while a slider has them.
      onKeyDown={(e) => e.stopPropagation()}
      onKeyUp={(e) => e.stopPropagation()}
      // A button or a switch pressed with the pointer does not keep them: the keys are the game's again at once.
      onClick={(e) => {
        const el = document.activeElement
        if (e.detail && el instanceof HTMLElement && e.currentTarget.contains(el) && !el.matches('input:not([type=checkbox]), textarea, [role=slider], [aria-haspopup]')) el.blur()
      }}
    >
      {/* Shut, it is this alone: a small button. The header is the handle: a tap opens or closes the panel, a drag moves it. touch-none keeps iOS from
          scrolling or zooming the page under the finger. */}
      <Button
        ref={header}
        variant="ghost"
        size={open ? 'default' : 'icon-lg'}
        aria-label={`开发者面板${unsaved.length ? `，未保存 ${unsaved.length} 项` : ''}`}
        aria-expanded={open}
        className={`shrink-0 cursor-grab touch-none rounded-xl active:cursor-grabbing ${open ? 'h-auto w-full justify-between px-3 py-2' : 'relative'}`}
        onPointerDown={press}
        onPointerMove={move}
        onPointerUp={release}
        onPointerCancel={release}
        onClick={() => {
          if (dragged.current) dragged.current = false
          else setOpen(!open)
        }}
      >
        {open ? (
          <>
            <span>
              开发者面板
              {unsaved.length ? <span className="text-muted-foreground"> · 未保存 {unsaved.length} 项</span> : null}
            </span>
            <ChevronUp />
          </>
        ) : (
          <>
            <SquareTerminal />
            {unsaved.length > 0 && <span className="absolute top-1 right-1 size-2 rounded-full bg-primary" />}
          </>
        )}
      </Button>
      {open && (
        <div className="flex min-h-0 flex-col gap-4 overflow-y-auto px-3 pb-3">
          {user && (
            <section className="flex flex-col gap-2">
              <h2 className="flex justify-between font-medium">
                <span>
                  账号 <span className="font-normal text-muted-foreground">{user.name}</span>
                </span>
                <span className="font-normal tabular-nums">筹码 {user.chips.toLocaleString('zh-CN')}</span>
              </h2>
              <div className="flex items-center gap-2">
                <Input
                  type="text"
                  inputMode="text"
                  autoCapitalize="characters"
                  autoCorrect="off"
                  spellCheck={false}
                  aria-label="筹码数"
                  className="w-0 min-w-0 flex-1 tabular-nums"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                />
                {floor > 0 && <span className="whitespace-nowrap text-muted-foreground tabular-nums">最低 {floor.toLocaleString('zh-CN')}</span>}
              </div>
              <div className="flex gap-2">
                <Button variant="secondary" size="sm" disabled={typed === null || changing} onClick={() => void change({ add: typed! })}>
                  增加
                </Button>
                <Button variant="secondary" size="sm" disabled={typed === null || changing} onClick={() => void change({ add: -typed! })}>
                  减少
                </Button>
                <Button variant="secondary" size="sm" disabled={typed === null || changing} onClick={() => void change({ set: typed! })}>
                  设为
                </Button>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="tabular-nums">
                  已领取 {user.claims}/{CLAIMS} 次
                </span>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={!user.claims || changing}
                  onClick={async () => {
                    setChanging(true)
                    setChipsStatus((await resetClaims()) ? '' : '重置失败')
                    setChanging(false)
                  }}
                >
                  重置领取次数
                </Button>
              </div>
              {chipsStatus && <p className="text-muted-foreground">{chipsStatus}</p>}
            </section>
          )}
          {user && <Separator />}
          {sections}
          {sections && <Separator />}
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" disabled={!unsaved.length} title="写入 src/settings 中的 JSON 文件" onClick={() => void save(tunables.filter((t) => keys(t).some((k) => values[t.name][k] !== t.saved[k])))}>
              保存
            </Button>
            <Button variant="outline" size="sm" disabled={!offDefault} title="全部改回代码中的默认值，并写入 JSON 文件" onClick={reset}>
              恢复默认值
            </Button>
            {actions.map((a) => (
              <Button key={a.label} variant="outline" size="sm" title={a.title} onClick={a.run}>
                {a.label}
              </Button>
            ))}
            {status && <span className="text-muted-foreground">{status}</span>}
          </div>
          <div className="flex items-center justify-between">
            <Label htmlFor="dev-fps">帧率</Label>
            <Switch
              id="dev-fps"
              checked={fps}
              onCheckedChange={(on) => {
                setFpsShown(on)
                setFps(on)
              }}
            />
          </div>
          {tunables.map((t) => {
            const groups = [...new Set(keys(t).map((k) => t.knobs[k].group))]
            return (
              <section key={t.name} className="flex flex-col gap-3">
                <Separator />
                <h2 className="font-medium">
                  {t.title} <span className="font-normal text-muted-foreground">src/settings/{t.name}.json</span>
                </h2>
                {groups.map((group) => (
                  <fieldset key={group} className="flex flex-col gap-3">
                    <legend className="mb-2 text-xs text-muted-foreground">{group}</legend>
                    {keys(t)
                      .filter((k) => t.knobs[k].group === group)
                      .map((k) => {
                        const knob = t.knobs[k]
                        const v = values[t.name][k]
                        const off = v !== t.defaults[k]
                        const id = `dev-${t.name}-${k}`
                        const back = off && (
                          <Button variant="ghost" size="icon-xs" aria-label="改回默认值" title={`改回默认值 ${shown(knob.step, t.defaults[k])}`} onClick={() => set(t, k, t.defaults[k])}>
                            <RotateCcw />
                          </Button>
                        )
                        const name = (
                          <Label htmlFor={id} className={off ? 'text-primary' : 'font-normal'}>
                            {knob.label}
                            {v !== t.saved[k] ? ' •' : ''}
                          </Label>
                        )
                        // An on/off setting: its name, and a switch at the right.
                        if (knob.switch)
                          return (
                            <div key={k} className="flex items-center justify-between">
                              {name}
                              <span className="flex items-center gap-2">
                                {back}
                                <Switch id={id} checked={v === 1} onCheckedChange={(on) => set(t, k, on ? 1 : 0)} />
                              </span>
                            </div>
                          )
                        return (
                          <div key={k} className="flex flex-col gap-2">
                            <div className="flex h-6 items-center justify-between">
                              {name}
                              <span className="flex items-center gap-1 tabular-nums">
                                {back}
                                {shown(knob.step, v)}
                              </span>
                            </div>
                            <Slider id={id} min={knob.min} max={knob.max} step={knob.step} value={[v]} onValueChange={(x) => set(t, k, Array.isArray(x) ? x[0] : x)} />
                          </div>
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
