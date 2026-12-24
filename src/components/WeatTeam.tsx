import type { ReactNode } from 'react'
import { UserMultipleIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { cn } from 'cn'

import { ACCENT } from '@/components/accent'
import { GlassButton, GlassPopover, GlassPopoverContent, GlassPopoverTrigger } from '@/components/kit'
import { EffectMarks } from '@/components/WeatEffects'
import { keepNoFocus } from '@/components/weatPlace'
import { t } from '@/i18n'
import type { Mate } from '@/weat/net'
import type { Listed, Play } from '@/weat/play'
import { cityName } from '@/weat/say'
import { healthMost } from '@/weat/stats'
import { BAR, BODY, CONTROL, CORNER, GROUND, LABEL, NOTE, SMALL, VALUE } from '@/weat/style'
import { TEAM_MAX, type TeamNow } from '@/weat/teams'

// The player's team in Weat (weat/teams.ts), in the corner at the top left: under how many are in the world, one plate
// for each of the others, with their health and what they are under; pressed, how they are, as on one's own screen
// (WeatPlayer.tsx). Who is in the world, to be asked into it, opens from their number.

/** The focus stays where it is. */
const KEEP_FOCUS = () => undefined

/** How many are in the world; pressed, who, the player first and their team next: the others to be asked into it, or answered; and the way out of it. `id`: the player's own. */
export function Online({ play, id, count, team, people, isOpen, onOpenChange }: { play: Play; id: string; count: number; team: TeamNow; people: readonly Listed[]; isOpen: boolean; onOpenChange: (isOpen: boolean) => void }) {
  const { members, asked, invites } = team
  const isOurs = (o: Listed) => o.id === id || members.some((m) => m.id === o.id)
  const listed = [...people.filter(isOurs), ...people.filter((o) => !isOurs(o))]
  const isFull = members.length >= TEAM_MAX
  return (
    <GlassPopover open={isOpen} onOpenChange={onOpenChange}>
      <GlassPopoverTrigger
        aria-label={t('weat.team.online', { n: count })}
        aria-keyshortcuts="T"
        onMouseDown={keepNoFocus}
        className={cn(LABEL, CORNER, "relative !h-6 !min-w-0 gap-1 !rounded-lg !border-0 !px-2 before:absolute before:-inset-2.5 before:content-[''] landscape-phone:!h-5 landscape-phone:!px-1.5")}
      >
        <HugeiconsIcon icon={UserMultipleIcon} className="size-3.5" />
        {count}
      </GlassPopoverTrigger>
      {/* (The keys stay the player's: they walk on with it open.) */}
      <GlassPopoverContent data-beside="" align="start" initialFocus={KEEP_FOCUS} finalFocus={KEEP_FOCUS} aria-label={t('weat.team.players')} onMouseDown={keepNoFocus} className="max-h-[min(24rem,calc(100dvh-5rem))] w-72 gap-3 overflow-y-auto overscroll-contain">
        <ul className="flex flex-col gap-2">
          {listed.map((o) => (
            <Person key={o.id} {...o}>
              {isOurs(o) ? null : invites.some((i) => i.id === o.id) ? (
                <GlassButton material="tinted" className={ACCENT} onClick={() => play.answer(o.id, true)}>
                  {t('weat.team.accept')}
                </GlassButton>
              ) : (
                <GlassButton disabled={isFull || asked.includes(o.id)} onClick={() => play.invite(o.id)}>
                  {t(asked.includes(o.id) ? 'weat.team.invited' : 'weat.team.invite')}
                </GlassButton>
              )}
            </Person>
          ))}
        </ul>
        {members.length > 0 && (
          <GlassButton className="text-destructive w-full shrink-0" onClick={() => play.quitTeam()}>
            {t('weat.team.leave')}
          </GlassButton>
        )}
      </GlassPopoverContent>
    </GlassPopover>
  )
}

function Person({ name, level, city, children }: Listed & { children: ReactNode }) {
  return (
    <li className={cn(BODY, 'flex min-h-10 items-center justify-between gap-3')}>
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="truncate leading-5">{name}</span>
        {level && (
          <span className={cn(NOTE, 'truncate')}>
            {t.rich('weat.player.levelNow', { n: level })}
            {city && <> · <span className={VALUE}>{cityName(city)}</span></>}
          </span>
        )}
      </span>
      {children}
    </li>
  )
}

/** The others of the team, one under another. `id`: the player's own. */
export function TeamPlates({ team, mates, id, onOpen, className }: { team: TeamNow; mates: ReadonlyMap<string, Mate>; id: string; onOpen: (id: string) => void; className?: string }) {
  const others = team.members.filter((m) => m.id !== id)
  if (!others.length) return null
  return (
    <ul aria-label={t('weat.team.title')} data-team={others.length} className={cn('pointer-events-none flex flex-col items-start gap-1.5', className)}>
      {others.map((m) => (
        <li key={m.id}>
          <Plate name={m.name} mate={m.isHere ? mates.get(m.id) : undefined} isHere={m.isHere} onOpen={() => onOpen(m.id)} />
        </li>
      ))}
    </ul>
  )
}

/** One of them: what they are under stands beside the plate, so that every plate is as high as the others. */
function Plate({ name, mate, isHere, onOpen }: { name: string; mate?: Mate; isHere: boolean; onOpen: () => void }) {
  const share = mate ? Math.min(1, mate.health / healthMost(mate).value) : 0
  return (
    <GlassButton
      disabled={!mate}
      aria-label={mate ? t('weat.team.health', { name, health: mate.health }) : name}
      onMouseDown={keepNoFocus}
      onClick={onOpen}
      className="pointer-events-auto relative !h-auto items-center gap-1.5 !rounded-none bg-transparent !p-0 before:absolute before:-inset-[3px] before:content-[''] hover:bg-transparent"
    >
      <span className={cn(CONTROL, GROUND, 'flex h-9.5 w-32 flex-col justify-center gap-1 px-2')}>
        <span className="flex items-center justify-between gap-2 text-[13px] leading-4 font-medium">
          <span className="min-w-0 truncate">{name}</span>
          {isHere ? mate && <span className={cn(SMALL, share < LOW && 'text-destructive')}>{mate.health}</span> : <span className={NOTE}>{t('weat.team.offline')}</span>}
        </span>
        {isHere && (
          <span className={cn(BAR, 'block h-1.5')}>
            <span className="block h-full bg-danger transition-[width] duration-150 ease-out" style={{ width: `${share * 100}%` }} />
          </span>
        )}
      </span>
      {mate && <EffectMarks of={mate} className="max-h-9.5 max-w-21 overflow-hidden p-px sm:max-w-44" />}
    </GlassButton>
  )
}
/** With less of their health than this the number is red. */
const LOW = 0.3
