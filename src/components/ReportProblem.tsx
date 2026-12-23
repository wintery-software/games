import { useEffect, useState } from 'react'

import { ACCENT } from '@/components/accent'
import { GlassButton, GlassDialog, GlassDialogClose, GlassDialogContent, GlassDialogDescription, GlassDialogFooter, GlassDialogTitle, GlassInput } from '@/components/kit'
import { SCREENS, screenOf } from '@/components/nav'
import { framesNow, reportFacts } from '@/components/reportFacts'
import { notify } from '@/components/status'
import { t } from '@/i18n'
import { COMMON_REPORT_KINDS, REPORT_KINDS, REPORT_TEXT_MAX, type Frames, type ReportKind, type ReportSent } from '@/shared/report'

/**
 * What a game adds to a report of a problem met in it: the kinds of problem it has besides the common ones
 * (`connection` for a game played online, `progress` for one that keeps the player's progress), and what it says
 * of where the player is (`about`: the level, the round, the seat), asked when the report is sent.
 */
export type ReportPlace = { kinds?: ReportKind[]; about?: () => Record<string, unknown> }

/**
 * 遇到问题, opened from every game's settings menu (GameBase): a dialog with the player's words and the kinds of
 * problem to pick under them, sent with what the page knows then (reportFacts.ts) to the worker (worker/reports.ts).
 */
export default function ReportProblem({ open, place, game, onOpen, onClose }: { open: boolean; place?: ReportPlace; game: () => Record<string, unknown>; onOpen: () => void; onClose: () => void }) {
  const [text, setText] = useState('')
  const [kinds, setKinds] = useState<ReportKind[]>([])
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  // As the game was drawn before the dialog came over it.
  const [frames, setFrames] = useState<Frames | null>(null)
  const offered = REPORT_KINDS.filter((k) => COMMON_REPORT_KINDS.includes(k) || place?.kinds?.includes(k))
  useEffect(() => {
    if (!open) return
    setFrames(framesNow())
    setText('')
    setKinds([])
    setFailed(false)
    onOpen()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])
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
      onClose()
      notify(t('shared.report.sent'))
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }
  return (
    <GlassDialog open={open} onOpenChange={(o) => !o && !busy && onClose()}>
      <GlassDialogContent className="w-[min(92vw,420px)]">
        <GlassDialogTitle>{t('shared.report.title')}</GlassDialogTitle>
        {failed && <GlassDialogDescription className="text-red-600 dark:text-red-400">{t('shared.report.failed')}</GlassDialogDescription>}
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void send()
          }}
        >
          <GlassInput size="lg" className="w-full" placeholder={t('shared.report.placeholder')} maxLength={REPORT_TEXT_MAX} value={text} onValueChange={(v) => setText(String(v ?? ''))} clearLabel={t('shared.do.clear')} />
        </form>
        <div className="flex flex-wrap gap-2">
          {offered.map((k) => {
            const isOn = kinds.includes(k)
            return (
              <GlassButton key={k} size="md" material={isOn ? 'tinted' : 'clear'} className={isOn ? ACCENT : ''} aria-pressed={isOn} onClick={() => toggle(k)}>
                {t(`shared.report.kind.${k}`)}
              </GlassButton>
            )
          })}
        </div>
        <GlassDialogFooter>
          <GlassDialogClose disabled={busy}>{t('shared.do.cancel')}</GlassDialogClose>
          <GlassButton size="md" material="tinted" className={ACCENT} disabled={busy || (!kinds.length && !text.trim())} onClick={() => void send()}>
            {t('shared.report.send')}
          </GlassButton>
        </GlassDialogFooter>
      </GlassDialogContent>
    </GlassDialog>
  )
}

/** The game's screen as a report names it: its path and name. */
export function screenFacts(path: string) {
  const s = SCREENS[path]
  return { screen: path, name: s?.name ?? s?.title.replace(/ · Games$/, '') ?? path }
}
