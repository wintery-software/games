import { useState } from 'react'
import { MessageQuestionIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'

import { ACCENT } from '@/components/accent'
import { GlassButton, GlassDialog, GlassDialogClose, GlassDialogContent, GlassDialogDescription, GlassDialogFooter, GlassDialogTitle, GlassInput } from '@/components/kit'
import { SCREENS, screenOf } from '@/components/nav'
import { framesNow, reportFacts } from '@/components/reportFacts'
import { notify } from '@/components/status'
import { COMMON_REPORT_KINDS, REPORT_KIND_KEYS, REPORT_KINDS, REPORT_TEXT_MAX, type Frames, type ReportKind, type ReportSent } from '@/shared/report'

/**
 * What a game adds to a report of a problem met in it: the kinds of problem it has besides the common ones
 * (`connection` for a game played online, `progress` for one that keeps the player's progress), and what it says
 * of where the player is (`about`: the level, the round, the seat), asked when the report is sent.
 */
export type ReportPlace = { kinds?: ReportKind[]; about?: () => Record<string, unknown> }

/**
 * 遇到问题, at the top left of every game (GameBase): a dialog with the player's words and the kinds of problem
 * to pick under them, sent with what the page knows then (reportFacts.ts) to the worker (worker/reports.ts).
 */
export default function ReportProblem({ place, game, onCover }: { place?: ReportPlace; game: () => Record<string, unknown>; onCover?: (open: boolean) => void }) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [kinds, setKinds] = useState<ReportKind[]>([])
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  // As the game was drawn before the dialog came over it.
  const [frames, setFrames] = useState<Frames | null>(null)
  const offered = REPORT_KIND_KEYS.filter((k) => COMMON_REPORT_KINDS.includes(k) || place?.kinds?.includes(k))
  const show = (o: boolean) => {
    setOpen(o)
    onCover?.(o)
  }
  const start = () => {
    setFrames(framesNow())
    setText('')
    setKinds([])
    setFailed(false)
    show(true)
  }
  const toggle = (k: ReportKind) => setKinds((ks) => (ks.includes(k) ? ks.filter((x) => x !== k) : [...ks, k]))
  const send = async () => {
    if (busy || (!kinds.length && !text.trim())) return
    setBusy(true)
    setFailed(false)
    try {
      const path = screenOf(location.pathname) ?? location.pathname
      let about: Record<string, unknown> = {}
      try {
        about = place?.about?.() ?? {}
      } catch (e) {
        about = { aboutFailed: String(e) }
      }
      const body: ReportSent = { screen: path, kinds, text: text.trim(), facts: await reportFacts({ ...game(), ...about }, frames) }
      const res = await fetch('/api/reports', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      if (!res.ok) throw new Error(String(res.status))
      show(false)
      notify('反馈已提交')
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <GlassButton size="lg" material="clear" className="w-12 !px-0" aria-label="遇到问题" onClick={start}>
        <HugeiconsIcon icon={MessageQuestionIcon} />
      </GlassButton>
      <GlassDialog open={open} onOpenChange={(o) => !o && !busy && show(false)}>
        <GlassDialogContent className="w-[min(92vw,420px)]">
          <GlassDialogTitle>遇到问题</GlassDialogTitle>
          {failed && <GlassDialogDescription className="text-red-600 dark:text-red-400">提交失败，请稍后重试</GlassDialogDescription>}
          <form
            onSubmit={(e) => {
              e.preventDefault()
              void send()
            }}
          >
            <GlassInput size="lg" className="w-full" placeholder="描述问题" maxLength={REPORT_TEXT_MAX} value={text} onValueChange={(v) => setText(String(v ?? ''))} clearLabel="清除" />
          </form>
          <div className="flex flex-wrap gap-2">
            {offered.map((k) => {
              const isOn = kinds.includes(k)
              return (
                <GlassButton key={k} size="md" material={isOn ? 'tinted' : 'clear'} className={isOn ? ACCENT : ''} aria-pressed={isOn} onClick={() => toggle(k)}>
                  {REPORT_KINDS[k]}
                </GlassButton>
              )
            })}
          </div>
          <GlassDialogFooter>
            <GlassDialogClose disabled={busy}>取消</GlassDialogClose>
            <GlassButton size="md" material="tinted" className={ACCENT} disabled={busy || (!kinds.length && !text.trim())} onClick={() => void send()}>
              提交
            </GlassButton>
          </GlassDialogFooter>
        </GlassDialogContent>
      </GlassDialog>
    </>
  )
}

/** The game's screen as a report names it: its path and name. */
export function screenFacts(path: string) {
  const s = SCREENS[path]
  return { screen: path, name: s?.name ?? s?.title.replace(/ · Games$/, '') ?? path }
}
