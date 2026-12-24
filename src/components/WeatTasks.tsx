import { type ReactNode, useEffect, useReducer } from 'react'
import { cn } from 'cn'

import { ACCENT } from '@/components/accent'
import { DialogHead } from '@/components/DialogHead'
import { GlassButton, GlassDialog, GlassDialogContent } from '@/components/kit'
import { Coins } from '@/components/WeatCoins'
import type { PanelProps } from '@/components/WeatRoom'
import { t, textOf } from '@/i18n'
import type { Key, Said } from '@/i18n/keys'
import { backSaid, doneOf, endOf, errandSaid, giverAt, goalSaid, isDue, nextRoundAt, openOffers, roundOf, wayOf } from '@/weat/errands'
import type { Own } from '@/weat/net'
import type { Play } from '@/weat/play'
import { placeName, thingName } from '@/weat/say'
import { BODY, CORNER, LABEL, NAME, NOTE, PANEL_SMALL, VALUE, WHOLE, WORDS } from '@/weat/style'
import { CRATES_MOST, hasWork, isWorkLeft, movedNow, PAY_CRATE } from '@/weat/work'

// The player's tasks, the errand (weat/errands.ts) and the work (weat/work.ts) they are on, on the screen: in the corner
// at the top left, under the team; in the journal, all there is to know of each; and with whoever gives them out, those
// there are to take.

const nameOf = (said: string | Said) => (typeof said === 'string' ? said : textOf(said))

const MINUTE_MS = 60_000
/** What is there to take changes with the half hour: looked at again so often (ms). */
const LOOK_EVERY_MS = 5000
function useNow(play: Play) {
  const [, look] = useReducer((n: number) => n + 1, 0)
  useEffect(() => {
    const timer = setInterval(look, LOOK_EVERY_MS)
    return () => clearInterval(timer)
  }, [])
  return play.earthNow
}

/** What work brings in: so much for each crate. */
const WorkPay = () => (
  <span className="flex shrink-0 items-center gap-1.5">
    <span className={WORDS}>{t('weat.work.each')}</span>
    <Coins n={PAY_CRATE} />
  </span>
)
const Progress = ({ done, n }: { done: number; n: number }) => (
  <span className="tabular-nums">
    {done} / {n}
  </span>
)

/** In the corner: what each is, how much of it is done, and what it brings in; an errand all done, where to hand it in. */
export function TasksNow({ own, now, className }: { own: Own; now: number; className?: string }) {
  const { errand, job, pack, work } = own
  const done = errand ? doneOf(errand, pack, now) : 0
  const isDone = !!errand && done >= errand.n
  return (
    <div role="status" aria-label={t('weat.journal.title')} className={cn('flex flex-col items-start gap-1.5', className)}>
      {job && (
        <Now name={t('weat.work.name')} pay={<WorkPay />}>
          <Progress done={movedNow(work, now)} n={CRATES_MOST} />
        </Now>
      )}
      {errand && (
        <Now name={textOf(isDone ? backSaid(errand) : errandSaid(errand))} pay={<Coins n={errand.pay} />}>
          {!isDone && errand.n > 1 && <Progress done={done} n={errand.n} />}
        </Now>
      )}
    </div>
  )
}
const Now = ({ name, pay, children }: { name: string; pay: ReactNode; children: ReactNode }) => (
  <div className={cn(LABEL, CORNER, 'flex w-max max-w-full flex-col gap-1')}>
    <span className={WHOLE}>{name}</span>
    <span className="flex items-center gap-3">
      {pay}
      {children}
    </span>
  </div>
)

/** With whoever gives them out: what they are on, handed in there if it is due, and else what there is to take. */
export function TalkView({ fixture, own, play, ask }: PanelProps) {
  const now = useNow(play)
  const { errand, errandsTaken, job, pack, work } = own
  const place = play.place
  if (!place) return null
  const offers = errand ? [] : openOffers(place, play.myId, errandsTaken, roundOf(now))
  const isWork = !job && hasWork(place) && isWorkLeft(work, now)
  const isAsked = isWork || offers.length > 0
  const talk = (what: Record<string, unknown>) => ask({ talks: true, ...what })
  return (
    <GlassDialogContent className={cn(PANEL_SMALL, 'max-h-[82dvh] overflow-y-auto landscape-phone:max-h-[calc(100dvh-1rem)]')}>
      <DialogHead title={thingName(fixture)}>
        <Coins n={own.coins} />
      </DialogHead>
      <p className={BODY}>{t(isAsked ? 'weat.talk.asks' : errand || job ? 'weat.talk.waits' : 'weat.talk.none')}</p>
      <ul className="flex flex-col gap-3">
        {job && (
          <Task name={t('weat.work.name')} note={<Progress done={movedNow(work, now)} n={CRATES_MOST} />} pay={<WorkPay />}>
            <Quit onClick={() => play.quit('work')} />
          </Task>
        )}
        {errand && (
          <Task name={textOf(errandSaid(errand))} note={errand.n > 1 && <Progress done={doneOf(errand, pack, now)} n={errand.n} />} pay={<Coins n={errand.pay} />}>
            {isDue(errand, place, pack, now) ? <Take word="weat.errand.handIn" onClick={() => talk({ isDone: true })} /> : <Quit onClick={() => play.quit('errand')} />}
          </Task>
        )}
        {isWork && (
          <Task name={t('weat.work.name')} note={t('weat.work.crates', { n: CRATES_MOST - movedNow(work, now) })} pay={<WorkPay />}>
            <Take word="weat.errand.take" onClick={() => talk({ works: true })} />
          </Task>
        )}
        {offers.map((offer) => (
          <Task key={offer.id} name={textOf(errandSaid(offer))} note={offer.is === 'clear' && t('weat.errand.zombies', { n: offer.n })} pay={<Coins n={offer.pay} />}>
            <Take word="weat.errand.take" onClick={() => talk({ take: offer.id })} />
          </Task>
        ))}
      </ul>
      {!errand && !offers.length && <p className={NOTE}>{t('weat.errand.renewed', { n: Math.ceil((nextRoundAt(now) - now) / MINUTE_MS) })}</p>}
    </GlassDialogContent>
  )
}
const Task = ({ name, note, pay, children }: { name: string; note?: ReactNode; pay: ReactNode; children: ReactNode }) => (
  <li className="flex min-h-10 items-center gap-3 text-[15px] leading-5">
    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
      <span className={cn(WHOLE, 'font-medium')}>{name}</span>
      {note && <span className={NOTE}>{note}</span>}
    </div>
    {pay}
    {children}
  </li>
)
const Take = ({ word, onClick }: { word: Extract<Key, 'weat.errand.take' | 'weat.errand.handIn'>; onClick: () => void }) => (
  <GlassButton size="md" material="tinted" className={cn('shrink-0', ACCENT)} onClick={onClick}>
    {t(word)}
  </GlassButton>
)
const Quit = ({ onClick }: { onClick: () => void }) => (
  <GlassButton size="md" className="shrink-0" onClick={onClick}>
    {t('weat.errand.quit')}
  </GlassButton>
)

/** All they are on: where to, how far they are with it and what it brings in; the way there marked on the map, or given up. */
export function JournalDialog({ open, onOpenChange, play, own }: { open: boolean; onOpenChange: (open: boolean) => void; play: Play; own: Own }) {
  return (
    <GlassDialog data-window="journal" open={open} onOpenChange={onOpenChange}>
      <GlassDialogContent className={cn(PANEL_SMALL, 'max-h-[82dvh] overflow-y-auto landscape-phone:max-h-[calc(100dvh-1rem)]')}>
        <DialogHead title={t('weat.journal.title')} />
        <Journal play={play} own={own} />
      </GlassDialogContent>
    </GlassDialog>
  )
}
function Journal({ play, own }: { play: Play; own: Own }) {
  const now = useNow(play)
  const { errand, job, pack, work } = own
  if (!errand && !job) return <p className={cn(BODY, WORDS)}>{t('weat.journal.none')}</p>
  return (
    <ul className="divide-border flex flex-col divide-y *:py-4 *:first:pt-0 *:last:pb-0">
      {job && <Entry name={t('weat.work.name')} goal={placeName(job)} progress={<Progress done={movedNow(work, now)} n={CRATES_MOST} />} pay={<WorkPay />} onMark={() => play.setMark(giverAt(job))} onQuit={() => play.quit('work')} />}
      {errand && (
        <Entry
          name={textOf(errandSaid(errand))}
          goal={nameOf(goalSaid(errand, pack, now))}
          progress={errand.n > 1 && <Progress done={doneOf(errand, pack, now)} n={errand.n} />}
          pay={<Coins n={errand.pay} />}
          onMark={() => play.setMark(wayOf(errand, pack, now) ?? giverAt(endOf(errand)))}
          onQuit={() => play.quit('errand')}
        />
      )}
    </ul>
  )
}
const Entry = ({ name, goal, progress, pay, onMark, onQuit }: { name: string; goal: string; progress: ReactNode; pay: ReactNode; onMark: () => void; onQuit: () => void }) => (
  <li className="flex flex-col gap-3">
    <span className={cn(NAME, WHOLE)}>{name}</span>
    <dl className={cn('grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-[15px] leading-5 [&>dd]:justify-self-end [&>dd]:text-right', WORDS)}>
      <dt>{t('weat.journal.goal')}</dt>
      <dd className={cn(VALUE, WHOLE)}>{goal}</dd>
      {progress && (
        <>
          <dt>{t('weat.journal.progress')}</dt>
          <dd className={VALUE}>{progress}</dd>
        </>
      )}
      <dt>{t('weat.journal.pay')}</dt>
      <dd className={VALUE}>{pay}</dd>
    </dl>
    <div className="flex gap-2 *:flex-1">
      <GlassButton size="md" onClick={onQuit}>
        {t('weat.errand.quit')}
      </GlassButton>
      <GlassButton size="md" material="tinted" className={ACCENT} onClick={onMark}>
        {t('weat.journal.mark')}
      </GlassButton>
    </div>
  </li>
)
