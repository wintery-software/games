import { cn } from 'cn'

import { t } from '@/i18n'
import { dailyMost, GOAL_IDS, type GoalId, GOALS, nearR, POWERED, stageAt, STEPS, todayOf } from '@/weat/alliance'
import type { Own } from '@/weat/net'
import type { Play } from '@/weat/play'
import { BAR, BODY, NAME, NOTE, VALUE, WHOLE, WORDS } from '@/weat/style'
import { zoneOf } from '@/weat/zones'

// The alliance's goals (weat/alliance.ts) on the player's screen: how far everyone has brought each, what its next stage
// does, and what the player has added; in the journal all of them, and with an engineer theirs (WeatTasks.tsx).

/** What the stage under way does: what that is, and by how much, from what is so now. */
export function comes(goal: GoalId, stage: number): readonly [what: string, to: string] {
  const next = Math.min(stage + 1, GOALS[goal])
  if (goal === 'power') return [t('weat.alliance.lights'), POWERED[next - 1].map((id) => zoneOf(id).name).join(' / ')]
  if (goal === 'comms') return [t('weat.alliance.chat'), t('weat.alliance.metres', { n: nearR(next) })]
  if (goal === 'network') return [t('weat.alliance.most'), `${dailyMost(next)}`]
  return [t('weat.alliance.train'), t(`weat.alliance.step.${STEPS[next - 1]}`)]
}

export function Goal({ goal, own, play }: { goal: GoalId; own: Own; play: Play }) {
  const { stage, done, n } = stageAt(goal, play.goals.points[goal])
  // (Not told of yet.)
  if (!Number.isFinite(n)) return null
  const isFinished = stage === GOALS[goal]
  const name = t(`weat.alliance.goal.${goal}`)
  const [what, to] = comes(goal, stage)
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-3">
        <span className={cn(NAME, WHOLE)}>{name}</span>
        <span className={cn(NOTE, 'shrink-0')}>{isFinished ? t('weat.alliance.finished') : t.rich('weat.alliance.stage', { stage: stage + 1, n: GOALS[goal] })}</span>
      </div>
      <div role="meter" aria-label={name} aria-valuemin={0} aria-valuemax={n} aria-valuenow={done} className={cn(BAR, 'h-2')}>
        <div className="h-full bg-highlight" style={{ width: `${(done / n) * 100}%` }} />
      </div>
      <dl className={cn('grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 [&>dd]:justify-self-end [&>dd]:text-right', NOTE)}>
        {!isFinished && (
          <>
            <dt>{t('weat.journal.progress')}</dt>
            <dd className={VALUE}>
              {done} / {n}
            </dd>
          </>
        )}
        {goal === 'training' && (
          <>
            <dt>{t('weat.alliance.model')}</dt>
            <dd className={cn(VALUE, WHOLE)}>{play.goals.model}</dd>
          </>
        )}
        {(!isFinished || goal === 'comms' || goal === 'network') && (
          <>
            <dt>{what}</dt>
            <dd className={cn(VALUE, WHOLE)}>{to}</dd>
          </>
        )}
        <dt>{t('weat.alliance.given')}</dt>
        <dd className={VALUE}>{own.gave?.all[goal] ?? 0}</dd>
      </dl>
    </div>
  )
}

/** How much of what they may add in a day they have added. */
export const Today = ({ own, play, now }: { own: Own; play: Play; now: number }) => (
  <span className={cn(BODY, WORDS, 'shrink-0 whitespace-nowrap tabular-nums')}>
    {t('weat.alliance.today')}{' '}
    <span className={VALUE}>
      {todayOf(own.gave, now)} / {play.dailyMost}
    </span>
  </span>
)

/** What an errand of theirs adds, in place of what another pays. */
export const PointsPay = ({ n }: { n: number }) => <span className={cn(VALUE, 'shrink-0 whitespace-nowrap tabular-nums')}>{t('weat.alliance.points', { n })}</span>

/** All of them, under the player's tasks. */
export function Goals({ own, play, now }: { own: Own; play: Play; now: number }) {
  return (
    <section aria-label={t('weat.alliance.title')} className="border-border flex flex-col gap-4 border-t pt-4">
      <div className="flex flex-col gap-1">
        <div className="flex items-baseline justify-between gap-3">
          <h3 className={NAME}>{t('weat.alliance.title')}</h3>
          <Today own={own} play={play} now={now} />
        </div>
        <p className={NOTE}>{t('weat.alliance.motto')}</p>
      </div>
      {GOAL_IDS.map((goal) => (
        <Goal key={goal} goal={goal} own={own} play={play} />
      ))}
    </section>
  )
}
