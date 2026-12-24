import { UserMultipleIcon } from '@hugeicons/core-free-icons'
import { cn } from 'cn'

import { Icon } from '@/components/Icon'
import { GlassButton } from '@/components/kit'
import { EffectMarks } from '@/components/WeatEffects'
import { keepNoFocus } from '@/components/weatPlace'
import { t } from '@/i18n'
import type { Mate } from '@/weat/net'
import { healthMost } from '@/weat/stats'
import { BAR, CORNER, FULL, GROUND, LABEL, NOTE, SMALL } from '@/weat/style'
import type { TeamNow } from '@/weat/teams'

// The player's team in Weat (weat/teams.ts), in the corner at the top left: under how many are in the world, one plate
// for each of the others, with their health and what they are under; pressed, how they are, as on one's own screen
// (WeatPlayer.tsx). Who is in the world, to be asked into it, opens from their number (WeatSocial.tsx).

/** How many are in the world; pressed, who (WeatSocial.tsx). */
export function Online({ count, isOpen, onPress }: { count: number; isOpen: boolean; onPress: () => void }) {
  return (
    <GlassButton
      aria-label={t('weat.team.online', { n: count })}
      aria-keyshortcuts="T"
      aria-expanded={isOpen}
      onClick={onPress}
      onMouseDown={keepNoFocus}
      className={cn(LABEL, CORNER, "relative !h-6 !min-w-0 gap-1 !border-0 !px-2 before:absolute before:-inset-2.5 before:content-[''] landscape-phone:!h-5 landscape-phone:!px-1.5")}
    >
      <Icon icon={UserMultipleIcon} className="size-3.5" />
      {count}
    </GlassButton>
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
      className="pointer-events-auto relative !h-auto items-center gap-1.5 bg-transparent !p-0 before:absolute before:-inset-[3px] before:content-[''] hover:bg-transparent"
    >
      <span className={cn(GROUND, 'flex h-9.5 w-32 flex-col justify-center gap-1 px-2')}>
        <span className="flex items-center justify-between gap-2 text-[13px] leading-4 font-medium">
          <span className="min-w-0 truncate">{name}</span>
          {isHere ? mate && <span className={cn(SMALL, share < LOW && 'text-destructive')}>{mate.health}</span> : <span className={NOTE}>{t('weat.team.offline')}</span>}
        </span>
        {isHere && (
          <span className={cn(BAR, 'mx-0.5 mb-0.5 block h-1.5')}>
            <span className={cn(FULL, 'block h-full bg-danger transition-[width] duration-150 ease-out')} style={{ width: `${share * 100}%` }} />
          </span>
        )}
      </span>
      {mate && <EffectMarks of={mate} className="max-h-9.5 max-w-21 overflow-hidden p-px sm:max-w-44" />}
    </GlassButton>
  )
}
/** With less of their health than this the number is red. */
const LOW = 0.3
