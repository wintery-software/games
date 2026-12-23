import type { ReactNode } from 'react'
import { cn } from 'cn'

import { GlassButton, GlassDialogClose, GlassDialogContent, GlassDialogTitle, Tip } from '@/components/kit'
import { Details, type FactRow } from '@/components/WeatDetails'
import { factsOf as effectFactsOf } from '@/components/WeatEffects'
import { factsOf as gearFactsOf, Picture, type PictureOf } from '@/components/WeatPack'
import { CODEX, CODEX_ENTRIES, type CodexEntry, type CodexSection, entriesOf } from '@/weat/codex'
import { effectIcon } from '@/weat/effectIcons'
import { effectOf } from '@/weat/effectKinds'
import { gearOf } from '@/weat/gear'
import type { Play } from '@/weat/play'
import { type ZombieInfo, type ZombieKind, zombieOf } from '@/weat/zombies'

// The codex (weat/codex.ts) on the screen: every kind there is, a picture each, told of in its tip; of one not met
// there is only a question mark.

const zombiePictures = new WeakMap<Play, Map<ZombieKind, string>>()
/** Each zombie's picture, taken once by the stage. */
function zombiePictureOf(play: Play, kind: ZombieKind) {
  const pictures = zombiePictures.get(play) ?? new Map<ZombieKind, string>()
  zombiePictures.set(play, pictures)
  if (!pictures.has(kind)) pictures.set(kind, play.stage.zombiePicture(kind))
  return pictures.get(kind)
}

function zombieFactsOf({ health, damage, v, everyS, coins, gives, guard, spitR, burst, screamR }: ZombieInfo): FactRow[] {
  return [
    ['血量', `${health}`],
    ...(damage ? [['伤害', `${damage}`] as const, ['攻击速度', `${+(1 / everyS).toFixed(2)} 次/s`] as const] : []),
    ['移动速度', `${v} m/s`],
    ...(guard ? [['正面伤害减免', `${Math.round((1 - guard) * 100)}%`] as const] : []),
    ...(spitR ? [['喷吐距离', `${spitR} m`] as const] : []),
    ...(burst ? [['自爆伤害', `${burst.damage}`] as const, ['自爆范围', `${burst.r} m`] as const] : []),
    ...(screamR ? [['尖叫范围', `${screamR} m`] as const] : []),
    ...(gives ? [['造成状态', gives.map((g) => effectOf(g.effect).name).join('、')] as const] : []),
    ['金币', `${coins}`],
  ]
}

/** What is told of each kind of a section, and its picture. */
function shownOf(section: CodexSection, play: Play, pictureOf: PictureOf): { name: string; facts: () => readonly FactRow[]; picture: () => ReactNode }[] {
  if (section.of === 'zombie') return section.kinds.map((k) => ({ name: zombieOf(k).name, facts: () => zombieFactsOf(zombieOf(k)), picture: () => <Picture src={zombiePictureOf(play, k)} className="size-16" /> }))
  if (section.of === 'gear') return section.kinds.map((k) => ({ name: gearOf(k).name, facts: () => gearFactsOf({ kind: k, n: 1 }, gearOf(k)), picture: () => <Picture src={pictureOf(k)} className="size-9" /> }))
  return section.kinds.map((k) => ({
    name: effectOf(k).name,
    facts: () => effectFactsOf(k),
    picture: () => <img src={effectIcon(k)} alt="" draggable={false} className={cn('pointer-events-none size-9 rounded-lg ring-[1.5px]', effectOf(k).isGood ? 'ring-emerald-400' : 'ring-red-400')} />,
  }))
}

const Count = ({ n, of }: { n: number; of: number }) => (
  <span className="text-muted-foreground text-[13px] font-normal tabular-nums">
    {n} / {of}
  </span>
)

export function CodexDialog({ codex, play, pictureOf }: { codex: readonly CodexEntry[]; play: Play; pictureOf: PictureOf }) {
  const met = new Set(codex)
  const countOf = (entries: readonly CodexEntry[]) => entries.filter((e) => met.has(e)).length
  return (
    <GlassDialogContent className="flex max-h-[78dvh] w-[min(94vw,680px)] flex-col gap-3 overflow-hidden max-sm:px-3 sm:max-w-none landscape-phone:max-h-[calc(100dvh-1rem)] landscape-phone:gap-2 landscape-phone:py-3">
      <div className="flex items-center gap-3">
        <GlassDialogTitle>图鉴</GlassDialogTitle>
        <Count n={countOf(CODEX_ENTRIES)} of={CODEX_ENTRIES.length} />
        <GlassDialogClose className="ml-auto">关闭</GlassDialogClose>
      </div>
      <div className="-mx-1 flex min-h-0 flex-col gap-4 overflow-y-auto overscroll-contain p-1">
        {CODEX.map((section) => {
          const entries = entriesOf(section)
          const isLarge = section.of === 'zombie'
          const height = isLarge ? '!h-18' : 'h-12'
          return (
            <section key={section.name} aria-label={section.name} className="flex flex-col gap-2">
              <h3 className="flex items-baseline gap-2 text-[15px] leading-5 font-semibold">
                {section.name}
                <Count n={countOf(entries)} of={entries.length} />
              </h3>
              <div className={cn('grid gap-2', isLarge ? 'grid-cols-[repeat(auto-fill,minmax(4.25rem,1fr))]' : 'grid-cols-[repeat(auto-fill,minmax(3rem,1fr))]')}>
                {shownOf(section, play, pictureOf).map(({ name, facts, picture }, i) =>
                  met.has(entries[i]) ? (
                    <Tip key={entries[i]} content={<Details name={name} facts={facts()} />}>
                      <GlassButton size="lg" aria-label={name} className={cn('w-full min-w-0 rounded-xl !px-0', height)}>
                        {picture()}
                      </GlassButton>
                    </Tip>
                  ) : (
                    <GlassButton key={entries[i]} size="lg" disabled aria-label="未解锁" className={cn('w-full min-w-0 rounded-xl !px-0 text-[20px] font-semibold', height)}>
                      ?
                    </GlassButton>
                  ),
                )}
              </div>
            </section>
          )
        })}
      </div>
    </GlassDialogContent>
  )
}
