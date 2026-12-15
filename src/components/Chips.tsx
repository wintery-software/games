import { useEffect, useLayoutEffect, useRef, useState } from 'react'

import { ChipArt } from '@/components/CardArt'
import { GlassCard } from '@/components/liquid-glass'
import { CLEAR_OPTICS, CLEAR_TINT } from '@/components/Pill'

// The account's chips at a table, and what the last round came to beside them: the same in every game.
// The number turns like an odometer, one reel per digit; a digit that comes or goes opens or closes its place,
// so whatever holds the chips grows and shrinks with them.

/** A reel's turn to its new digit. */
export const REEL_MS = 500
/** A place opening or closing, and the round's result coming or going. */
export const GROW_MS = 250
const EASE = 'cubic-bezier(0.2, 0.8, 0.2, 1)'
/** Each reel carries 0–9 three times: it turns forwards or backwards past 9 and 0, then sits in the middle set. */
const ROWS = 10
const STRIP = Array.from({ length: ROWS * 3 }, (_, i) => i % ROWS)

const still = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
const rowAt = (row: number) => `translateY(${(-row / STRIP.length) * 100}%)`

/** One digit's reel. `dir`: which way the number went (by its size), for the way the reel turns. `from`: where a new one starts. */
function Digit({ d, dir, from }: { d: number; dir: number; from: number | null }) {
  const strip = useRef<HTMLSpanElement>(null)
  // The digit the reel was last sent to: a new one starts at `from` and turns to its own.
  const at = useRef(from ?? d)
  useLayoutEffect(() => {
    if (strip.current) strip.current.style.transform = rowAt(ROWS + at.current)
  }, [])
  useLayoutEffect(() => {
    const el = strip.current
    const was = at.current
    at.current = d
    if (!el || was === d) return
    const rest = ROWS + d
    if (still()) {
      el.style.transition = 'none'
      el.style.transform = rowAt(rest)
      return
    }
    const to = dir >= 0 ? rest + (d < was ? ROWS : 0) : rest - (d > was ? ROWS : 0)
    // From where the last turn ended (cut short if it was still turning), straight to the new digit.
    el.style.transition = 'none'
    el.style.transform = rowAt(ROWS + was)
    void el.offsetHeight
    el.style.transition = `transform ${REEL_MS}ms ${EASE}`
    el.style.transform = rowAt(to)
  }, [d, dir])
  // Once turned past 9 or 0, it sits again in the middle set, unseen.
  const settle = () => {
    const el = strip.current
    if (!el) return
    el.style.transition = 'none'
    el.style.transform = rowAt(ROWS + at.current)
  }
  return (
    <span ref={strip} className="flex flex-col" onTransitionEnd={settle}>
      {STRIP.map((n, i) => (
        <span key={i} className="h-[1.5em] text-center">
          {n}
        </span>
      ))}
    </span>
  )
}

type Place = { key: string; at: number; ch: string }

/**
 * The places of a number's text. The signs before it keep theirs; its digits and commas are counted from the
 * right, so they keep their reels as it grows or shrinks.
 */
const places = (text: string): Place[] => {
  const lead = text.search(/\d/)
  return [...text].map((ch, i, all) => {
    if (i < lead) return { key: `p${i}${ch}`, at: i - all.length - 1e6, ch }
    const r = all.length - 1 - i
    return { key: /\d/.test(ch) ? `d${r}` : `s${r}${ch}`, at: -r, ch }
  })
}

/** A place of the number: it opens as it comes, and closes before it goes. */
function Slot({ place, dir, fresh, out, onGone }: { place: Place; dir: number; fresh: boolean; out: boolean; onGone: (key: string) => void }) {
  const el = useRef<HTMLSpanElement>(null)
  const leave = useRef<Animation | null>(null)
  useLayoutEffect(() => {
    const e = el.current
    if (!e || !fresh || still()) return
    e.animate([{ width: '0px', opacity: 0 }, { width: `${e.offsetWidth}px`, opacity: 1 }], { duration: GROW_MS, easing: EASE })
    // (Only as it first comes.)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useLayoutEffect(() => {
    const e = el.current
    if (!e) return
    if (!out) {
      // Back before it had gone.
      leave.current?.cancel()
      leave.current = null
      return
    }
    if (still()) return onGone(place.key)
    const a = e.animate([{ width: `${e.offsetWidth}px`, opacity: 1 }, { width: '0px', opacity: 0 }], { duration: GROW_MS, easing: EASE, fill: 'forwards' })
    leave.current = a
    a.onfinish = () => onGone(place.key)
  }, [out, place.key, onGone])
  const digit = /\d/.test(place.ch)
  return (
    <span ref={el} className="inline-block h-[1.5em] overflow-hidden whitespace-pre">
      {digit ? (
        // (A digit fades at the reel's top and bottom edges as it turns past them: the fade on a window of the
        // digit's own width, which never changes, not on the place, whose width opens and closes: a mask on a box
        // that changes size can be left at the size it was drawn at (on an iPhone, the digits cut as narrow as they
        // came in).)
        <span className="block h-[1.5em] w-max overflow-hidden [mask-image:linear-gradient(transparent,#000_20%,#000_80%,transparent)]">
          <Digit d={Number(place.ch)} dir={dir} from={fresh && !still() ? 0 : null} />
        </span>
      ) : (
        place.ch
      )}
    </span>
  )
}

/** A number that turns to its new value like an odometer. `grow`: its places open as it first comes. */
export function Reel({ value, format, grow = false, className = '' }: { value: number; format: (n: number) => string; grow?: boolean; className?: string }) {
  const text = format(value)
  const now = places(text)
  const keys = new Set(now.map((p) => p.key))
  // Which way the number went, by its size: a reel turns forwards as it grows.
  const last = useRef(value)
  const dir = Math.sign(Math.abs(value) - Math.abs(last.current))
  useEffect(() => {
    last.current = value
  }, [value])

  // The places it had at the last change, and those it no longer has, still closing.
  const before = useRef(grow ? [] : now)
  const [gone, setGone] = useState<Place[]>([])
  const fresh = new Set(now.filter((p) => !before.current.some((b) => b.key === p.key)).map((p) => p.key))
  useLayoutEffect(() => {
    const left = before.current.filter((p) => !keys.has(p.key))
    before.current = now
    setGone((g) => {
      const kept = g.filter((p) => !keys.has(p.key) && !left.some((l) => l.key === p.key))
      return left.length || kept.length !== g.length ? [...kept, ...left] : g
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text])
  const drop = useRef((key: string) => setGone((g) => g.filter((p) => p.key !== key))).current
  const all = [...now, ...gone.filter((p) => !keys.has(p.key))].sort((a, b) => a.at - b.at)

  return (
    <span className={`relative inline-flex leading-[1.5] ${className}`}>
      <span className="sr-only">{text}</span>
      <span aria-hidden className="inline-flex">
        {all.map((p) => (
          <Slot key={p.key} place={p} dir={dir} fresh={fresh.has(p.key)} out={!keys.has(p.key)} onGone={drop} />
        ))}
      </span>
    </span>
  )
}

/** What the last round came to: it opens beside the chips and counts up from 0, green for a win, red for a loss. */
function Net({ net, money, out, onGone }: { net: number; money: (n: number) => string; out: boolean; onGone: () => void }) {
  const el = useRef<HTMLSpanElement>(null)
  const leave = useRef<Animation | null>(null)
  const [value, setValue] = useState(() => (still() ? net : 0))
  useEffect(() => {
    const id = requestAnimationFrame(() => setValue(net))
    return () => cancelAnimationFrame(id)
  }, [net])
  useLayoutEffect(() => {
    const e = el.current
    if (!e || still()) return
    e.animate([{ paddingLeft: '0px', opacity: 0 }, { paddingLeft: '8px', opacity: 1 }], { duration: GROW_MS, easing: EASE })
  }, [])
  useLayoutEffect(() => {
    const e = el.current
    if (!e) return
    if (!out) {
      leave.current?.cancel()
      leave.current = null
      return
    }
    if (still()) return onGone()
    const a = e.animate([{ width: `${e.offsetWidth}px`, paddingLeft: '8px', opacity: 1 }, { width: '0px', paddingLeft: '0px', opacity: 0 }], { duration: GROW_MS, easing: EASE, fill: 'forwards' })
    leave.current = a
    a.onfinish = onGone
  }, [out, onGone])
  const sign = net > 0 ? '+' : net < 0 ? '−' : '±'
  const tone = net > 0 ? 'text-emerald-300' : net < 0 ? 'text-rose-300' : 'text-slate-200'
  return (
    <span ref={el} className={`inline-flex overflow-hidden pl-2 ${tone}`}>
      <Reel value={value} format={(n) => sign + money(Math.abs(n))} grow />
    </span>
  )
}

/**
 * The chips, and what the last round came to (`net`, or null between rounds), on a pill of glass that grows and
 * shrinks with them. `className`: the pill's height and padding.
 */
export default function Chips({ chips, net, money, size, gap = 'ml-2', className = '' }: { chips: number; net: number | null; money: (n: number) => string; size: number; gap?: string; className?: string }) {
  // The result, kept while it closes.
  const [shown, setShown] = useState(net)
  const [leaving, setLeaving] = useState(false)
  if (net !== null && (net !== shown || leaving)) {
    setShown(net)
    setLeaving(false)
  } else if (net === null && shown !== null && !leaving) setLeaving(true)
  const gone = useRef(() => {
    setShown(null)
    setLeaving(false)
  }).current
  // (Not `live`: like the tables' other glass, it reads what is behind it again as the scene changes, not every frame.)
  return (
    <GlassCard tint={CLEAR_TINT} optics={CLEAR_OPTICS} className={`flex items-center rounded-full text-[15px] font-semibold tabular-nums ${className}`}>
      <ChipArt chip={100} size={size} />
      <Reel value={chips} format={money} className={gap} />
      {shown !== null && <Net net={shown} money={money} out={leaving} onGone={gone} />}
    </GlassCard>
  )
}
