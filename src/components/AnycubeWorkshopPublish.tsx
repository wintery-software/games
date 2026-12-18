import { useCallback, useEffect, useRef, useState } from 'react'
import { RepeatIcon, Route01Icon, Upload04Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'

import { ACCENT } from '@/components/accent'
import AnycubeCanvas from '@/components/AnycubeCanvas'
import AnycubeHint from '@/components/AnycubeHint'
import GameBase from '@/components/GameBase'
import { cssPx, isLandscapePhone, useLandscapePhone } from '@/components/layout'
import { GlassButton, GlassCard } from '@/components/liquid-glass'
import { GlassMenu, GlassMenuContent, GlassMenuGroup, GlassMenuLabel, GlassMenuRadioGroup, GlassMenuRadioItem, GlassMenuTrigger } from '@/components/liquid-glass/glass-menu'
import { GlassSelect } from '@/components/liquid-glass/glass-select'
import { go } from '@/components/nav'
import { notify } from '@/components/status'
import { useSettings } from '@/components/useSettings'
import { type Action, readLevel, solve } from '@/puzzles/anycube/game'
import { setSound } from '@/puzzles/anycube/sound'
import type { Stage } from '@/puzzles/anycube/stage'
import { publish } from '@/puzzles/anycube/workshop/api'
import { type Draft, clearedWay, toLevel } from '@/puzzles/anycube/workshop/draft'
import { loadDrafts } from '@/puzzles/anycube/workshop/store'

// A draft about to be published (?draft=), once its maker has won it: the way they won it in and the fewest, each
// played over on the board, every step shown by the head as a hint is (AnycubeHint) before it is made. With the two
// the same length, the maker's is the fewest, and is the one shown. Published from here, with both.

const LIST = '/puzzles/anycube/workshop/'
/** How long a step is shown before it is made, the board kept still before the first, and the pause before it is played over again (ms). */
const SHOW_MS = 900
const READY_MS = 700
const AGAIN_MS = 1200

type Which = 'mine' | 'best'

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** The draft asked for and its two ways, or null if it is not one won as it stands. */
function ways(): { draft: Draft; mine: Action[]; best: Action[] } | null {
  const id = new URLSearchParams(location.search).get('draft')
  const draft = id ? loadDrafts().find((d) => d.id === id) : undefined
  const mine = draft && clearedWay(draft)
  if (!draft || !mine) return null
  const best = solve(readLevel(toLevel(draft)))
  return best ? { draft, mine, best: best.length < mine.length ? best : mine } : null
}

export default function AnycubeWorkshopPublish() {
  const [got] = useState(ways)
  useEffect(() => {
    if (got) return
    notify('请先试玩通关')
    const id = new URLSearchParams(location.search).get('draft')
    go(`/puzzles/anycube/workshop/edit/${id ? `?id=${id}` : ''}`)
  }, [got])
  const sideways = useLandscapePhone()
  const [{ effects }] = useSettings()
  useEffect(() => setSound(effects), [effects])
  const stage = useRef<Stage | null>(null)
  const [which, setWhich] = useState<Which>('mine')
  // The step to be made next, shown by the head (null: none now).
  const [mark, setMark] = useState<{ step: Action; isOn: () => boolean } | null>(null)
  const [sending, setSending] = useState(false)
  const same = !!got && got.best.length === got.mine.length

  // The way played over from the start, and again as it is won; a new go stops the last.
  const goes = useRef(0)
  const replay = useCallback(
    async (w: Which) => {
      const s = stage.current
      if (!s || !got) return
      const me = ++goes.current
      const on = () => goes.current === me
      const still = async () => {
        while (on() && !s.isStill) await sleep(50)
      }
      while (on()) {
        setMark(null)
        s.showLevel(toLevel(got.draft), got.draft.world * 5)
        await sleep(READY_MS)
        await still()
        for (const step of got[w]) {
          if (!on()) return
          setMark({ step, isOn: () => true })
          await sleep(SHOW_MS)
          if (!on()) return
          setMark(null)
          s.act(step)
          await sleep(60)
          await still()
        }
        await sleep(AGAIN_MS)
      }
    },
    [got],
  )
  const onReady = useCallback(
    (s: Stage) => {
      stage.current = s
      void replay('mine')
    },
    [replay],
  )
  useEffect(
    () => () => {
      goes.current++
    },
    [],
  )
  const choose = (w: Which) => {
    setWhich(w)
    void replay(w)
  }
  const insets = useCallback(
    () =>
      isLandscapePhone()
        ? { top: cssPx('var(--bar)'), right: cssPx('var(--end)'), bottom: 0, left: cssPx('var(--side)') }
        : { top: cssPx('var(--bar)'), right: 0, bottom: cssPx('var(--foot, 0px)'), left: 0 },
    [],
  )
  // The board framed again as the bars round it change.
  useEffect(() => {
    const again = () => requestAnimationFrame(() => stage.current?.refit())
    const mo = new MutationObserver(again)
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['style'] })
    again()
    return () => mo.disconnect()
  }, [sideways])

  const send = async () => {
    if (!got) return
    setSending(true)
    const r = await publish(got.draft, got.mine, got.best)
    setSending(false)
    if ('id' in r) {
      notify('已发布到创意工坊')
      return go(LIST)
    }
    notify(r.error === 'many' ? '发布的关卡已达上限' : '发布失败')
  }

  if (!got) return <div className="h-dvh bg-black" />
  const n = got.mine.length
  const m = got.best.length
  const options = [
    { value: 'mine', label: `你的解法 · ${n} 步` },
    { value: 'best', label: `最优解 · ${m} 步` },
  ]
  const tag = (
    <GlassCard className="pointer-events-none flex h-10 items-center rounded-full px-4 text-[15px] font-semibold whitespace-nowrap tabular-nums">{`你的解法即最优解 · ${n} 步`}</GlassCard>
  )
  const tagSideways = (
    <GlassCard className="pointer-events-none flex flex-col items-center gap-0.5 rounded-[24px] px-2 py-2 text-[15px] font-semibold tabular-nums" aria-label={`你的解法即最优解 · ${n} 步`}>
      <span>最优</span>
      <span>{n} 步</span>
    </GlassCard>
  )
  const select = <GlassSelect label="解法" className="!w-48 gap-0 [&>:first-child]:sr-only" options={options} value={which} onValueChange={(v) => v && choose(v as Which)} />
  const menu = (
    <GlassMenu>
      <GlassMenuTrigger aria-label={`解法 ${options.find((o) => o.value === which)!.label}`} className="w-12 px-0">
        <HugeiconsIcon icon={Route01Icon} />
      </GlassMenuTrigger>
      <GlassMenuContent side="right" align="center">
        <GlassMenuGroup>
          <GlassMenuLabel>解法</GlassMenuLabel>
          <GlassMenuRadioGroup value={which} onValueChange={(v) => choose(v as Which)}>
            {options.map((o) => (
              <GlassMenuRadioItem key={o.value} value={o.value} closeOnSelect>
                {o.label}
              </GlassMenuRadioItem>
            ))}
          </GlassMenuRadioGroup>
        </GlassMenuGroup>
      </GlassMenuContent>
    </GlassMenu>
  )
  const again = <GlassButton size="lg" material="clear" className="w-12 !px-0" icon={<HugeiconsIcon icon={RepeatIcon} />} aria-label="重新播放" onClick={() => void replay(which)} />
  const publishWide = (
    <GlassButton size="lg" material="tinted" className={ACCENT} icon={<HugeiconsIcon icon={Upload04Icon} />} iconPosition="start" disabled={sending} onClick={() => void send()}>
      发布
    </GlassButton>
  )
  const publishRound = <GlassButton size="lg" material="tinted" className={`w-12 !px-0 ${ACCENT}`} icon={<HugeiconsIcon icon={Upload04Icon} />} aria-label="发布" disabled={sending} onClick={() => void send()} />

  return (
    <GameBase
      inGame={null}
      top={same ? { upright: tag, sideways: tagSideways } : { upright: select, sideways: menu }}
      bottomLeft={{ upright: again, sideways: again }}
      bottom={{ upright: publishWide, sideways: publishRound }}
    >
      <div className="relative h-dvh overflow-hidden bg-black">
        <AnycubeCanvas onReady={onReady} insets={insets} label={got.draft.name} />
        {mark && <AnycubeHint hint={mark} stage={stage} insets={insets} onOver={() => setMark(null)} />}
      </div>
    </GameBase>
  )
}
