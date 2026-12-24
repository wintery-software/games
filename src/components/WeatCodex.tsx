import { type KeyboardEvent, type ReactNode, useState } from 'react'
import { Apple01Icon, BaseballBatIcon, BicycleIcon, BulletIcon, FirstAidKitIcon, GunIcon, HeartPulseIcon, NutIcon, Robot01Icon, TShirtIcon } from '@hugeicons/core-free-icons'
import type { IconSvgElement } from '@hugeicons/react'
import { cn } from 'cn'

import { listOf, t } from '@/i18n'
import { CHOSEN } from '@/components/accent'
import { GlassButton } from '@/components/kit'
import { useUprightPhone } from '@/components/layout'
import { PanesDialog } from '@/components/PanesDialog'
import { Details, type FactRow } from '@/components/WeatDetails'
import { factsOf as effectFactsOf } from '@/components/WeatEffects'
import { QualityMark } from '@/components/WeatGearName'
import { factsOf as gearFactsOf, Picture, type PictureOf, rateText } from '@/components/WeatPack'
import { QUALITY_TEXT } from '@/components/weatQuality'
import { type BikeKind, BIKES, rideNoise, RIDES } from '@/weat/bikes'
import { healthOf } from '@/weat/carHarm'
import { TAXI_KINDS, taxiLook, type TaxiKind } from '@/weat/cars'
import { CODEX, CODEX_ENTRIES, type CodexEntry, type CodexSection, entriesByKind, entriesOf, type MachineKind } from '@/weat/codex'
import { TAXI_HUNT } from '@/weat/driverless'
import { RAM, ramHarmTo } from '@/weat/driving'
import { effectIcon } from '@/weat/effectIcons'
import { effectOf } from '@/weat/effectKinds'
import { gearOf, type GearKind, isGraded } from '@/weat/gear'
import type { Play } from '@/weat/play'
import { QUALITIES, type Quality } from '@/weat/quality'
import { bikeName, effectName, gearName, kindName, qualityWord, robotName, taxiName } from '@/weat/say'
import { NOTE } from '@/weat/style'
import { UNKNOWN_ICON } from '@/weat/unknownIcon'
import { ROBOT_LEVEL_MAX, type RobotInfo, type RobotKind, robotOf } from '@/weat/robots'

// The codex (weat/codex.ts) on the screen: its sections at the left, every kind of the one chosen at the
// right, a picture each, and what is told of the one picked; of one not met there is only a question mark. A thing that
// comes in qualities has one place, marked with the best of them met, and all of them met are told of together.

const isTaxi = (kind: MachineKind): kind is TaxiKind => (TAXI_KINDS as readonly MachineKind[]).includes(kind)

const isRiddenKind = (kind: MachineKind | BikeKind): kind is BikeKind => kind in BIKES

const machinePictures = new WeakMap<Play, Map<MachineKind | BikeKind, string>>()
/** Each machine's picture, taken once by the stage. */
function machinePictureOf(play: Play, kind: MachineKind | BikeKind) {
  const pictures = machinePictures.get(play) ?? new Map<MachineKind | BikeKind, string>()
  machinePictures.set(play, pictures)
  if (!pictures.has(kind)) pictures.set(kind, isRiddenKind(kind) ? play.stage.bikePicture(kind) : isTaxi(kind) ? play.stage.taxiPicture(kind) : play.stage.robotPicture(kind))
  return pictures.get(kind)
}

/** What is told of a kind: what grows with its level, from the first of them to the last. */
function robotFactsOf(kind: RobotKind): FactRow[] {
  const [first, last]: RobotInfo[] = [robotOf(kind), robotOf(kind, ROBOT_LEVEL_MAX)]
  const { damage, everyS, gives, guard, sprayR, burst, callR } = first
  const range = (of: (info: RobotInfo) => number) => `${of(first)}–${of(last)}`
  return [
    [t('weat.fact.level'), `1–${ROBOT_LEVEL_MAX}`],
    [t('weat.fact.health'), range((z) => z.health)],
    ...(damage ? [[t('weat.fact.damage'), range((z) => z.damage)] as const, [t('weat.fact.attackSpeed'), rateText(everyS)] as const] : []),
    [t('weat.fact.pace'), `${range((z) => +z.v.toFixed(1))} m/s`],
    ...(guard ? [[t('weat.fact.frontGuard'), `${Math.round((1 - guard) * 100)}%`] as const] : []),
    ...(sprayR ? [[t('weat.fact.sprayRange'), `${sprayR} m`] as const] : []),
    ...(burst ? [[t('weat.fact.burstDamage'), range((z) => z.burst!.damage)] as const, [t('weat.fact.burstRange'), `${burst.r} m`] as const] : []),
    ...(callR ? [[t('weat.fact.callRange'), `${callR} m`] as const] : []),
    ...(gives ? [[t('weat.fact.inflicts'), listOf(gives.map((g) => effectName(g.effect)))] as const] : []),
  ]
}

/** What is told of a taxi. The harm is of the slowest that does any, to its fastest. */
const taxiFacts = (kind: TaxiKind): FactRow[] => [
  [t('weat.fact.health'), healthOf(taxiLook(kind))],
  [t('weat.fact.damage'), [RAM.from, TAXI_HUNT.v].map((v) => Math.round(ramHarmTo(v))).join('–')],
  [t('weat.fact.pace'), `${TAXI_HUNT.v} m/s`],
  [t('weat.fact.weakPoint'), t(kind === 'driverless' ? 'weat.taxiEye.radar' : 'weat.taxiEye.camera')],
]

/** What is told of one on two wheels: as fast as it goes on the level, and what it takes of its rider then. */
function bikeFacts(kind: BikeKind): FactRow[] {
  const { v, soft, health, effort, helped, m } = RIDES[kind]
  const cost = +(BIKES[kind].goesBy === 'legs' ? effort : effort * helped).toFixed(2)
  return [
    [t('weat.fact.health'), health],
    [t('weat.fact.pace'), `${v} m/s`],
    [t('weat.fact.offRoadPace'), `${+(v * soft).toFixed(1)} m/s`],
    ...(m ? [[t('weat.fact.rideRange'), `${+(m / 1000).toFixed(1)} km`] as const] : []),
    ...(cost ? [[t('weat.fact.staminaCost'), `${cost}/s`] as const] : []),
    [t('weat.fact.heard'), `${Math.round(rideNoise(kind, v))} m`],
  ]
}

/** A thing in every quality of it met: a row for each with what is its own, one under another, then once what is the same in all there are. */
function GradedFacts({ kind, met, isInTwo }: { kind: GearKind; met: readonly Quality[]; isInTwo: boolean }) {
  const each = QUALITIES.map((q) => gearFactsOf({ kind, n: 1, q }))
  const valueIn = (q: Quality, name: string) => each[q].find(([n]) => n === name)?.[1]
  const isSame = ([name, value]: FactRow) => QUALITIES.every((q) => valueIn(q, name) === value)
  const own = each[0].filter((f) => !isSame(f)).map(([name]) => name)
  return (
    <Details name={gearName(kind)} value={<Count n={met.length} of={QUALITIES.length} />} facts={each[0].filter(isSame)} isInTwo={isInTwo}>
      <table className="w-fit text-left text-[13px] leading-5 whitespace-nowrap tabular-nums">
        <thead>
          <tr>
            <td />
            {own.map((name) => (
              <th key={name} scope="col" className="text-muted-foreground pl-2 font-normal">
                {name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {met.map((q) => (
            <tr key={q}>
              <th scope="row" className={cn('font-medium', QUALITY_TEXT[q])}>
                {qualityWord(gearOf(kind).is, q)}
              </th>
              {own.map((name) => (
                <td key={name} className="pl-2">
                  {valueIn(q, name)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </Details>
  )
}

/** What is told of each kind of a section, and its picture. */
function shownOf(section: CodexSection, play: Play, pictureOf: PictureOf): { name: string; facts: () => readonly FactRow[]; picture: () => ReactNode; graded?: GearKind }[] {
  if (section.of === 'robot') return section.kinds.map((k) => ({ name: isTaxi(k) ? taxiName(k) : robotName(k), facts: () => (isTaxi(k) ? taxiFacts(k) : robotFactsOf(k)), picture: () => <Picture src={machinePictureOf(play, k)} className="size-16" /> }))
  if (section.of === 'vehicle') return section.kinds.map((k) => ({ name: bikeName(k), facts: () => bikeFacts(k), picture: () => <Picture src={machinePictureOf(play, k)} className="size-16" /> }))
  if (section.of === 'gear') return section.kinds.map((k) => ({ name: gearName(k), facts: () => gearFactsOf({ kind: k, n: 1 }), picture: () => <Picture src={pictureOf(k)} className="relative size-9" />, ...(isGraded(k) && { graded: k }) }))
  return section.kinds.map((k) => ({
    name: effectName(k),
    facts: () => effectFactsOf(k),
    picture: () => <img src={effectIcon(k)} alt="" draggable={false} className={cn('pointer-events-none size-9 ring-2', effectOf(k).isGood ? 'ring-good' : 'ring-destructive')} />,
  }))
}

const Count = ({ n, of }: { n: number; of: number }) => (
  // (In the colour of what it is in: the row chosen is light.)
  <span className={cn(NOTE, 'font-normal text-current')}>
    {n} / {of}
  </span>
)

/** The cell the arrow key `key` goes to from `from`, in the grid as it lies; null: none that way. */
function cellBeside(grid: HTMLElement, from: HTMLElement, key: string) {
  const at = from.getBoundingClientRect()
  let nearest: HTMLElement | null = null
  let least = Infinity
  for (const cell of grid.querySelectorAll<HTMLElement>('button:not(:disabled)')) {
    const to = cell.getBoundingClientRect()
    const [x, y] = [to.left - at.left, to.top - at.top]
    const isThatWay = key === 'ArrowLeft' ? x < -1 && Math.abs(y) < 1 : key === 'ArrowRight' ? x > 1 && Math.abs(y) < 1 : key === 'ArrowUp' ? y < -1 : y > 1
    // (Up and down, the nearest row first, then the nearest in it.)
    const far = Math.abs(y) * 100 + Math.abs(x)
    if (isThatWay && far < least) (nearest = cell), (least = far)
  }
  return nearest
}

/** The kinds of a section, a cell each, and what is told of the one picked: beside them, or on a phone held upright under them. */
function Kinds({ section, met, play, pictureOf }: { section: CodexSection; met: ReadonlySet<CodexEntry>; play: Play; pictureOf: PictureOf }) {
  const isUnder = useUprightPhone()
  const entries = entriesByKind(section)
  /** Of each kind, which of its qualities are met; of one that comes in none, its one. */
  const metOf = entries.map((of) => QUALITIES.filter((q) => of[q] && met.has(of[q])))
  const kinds = shownOf(section, play, pictureOf)
  const [picked, setPicked] = useState<number | null>(null)
  const at = picked ?? metOf.findIndex((of) => of.length)
  const isLarge = section.of === 'robot' || section.of === 'vehicle'
  const height = isLarge ? '!h-18' : 'h-12'
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!e.key.startsWith('Arrow')) return
    const to = cellBeside(e.currentTarget, e.target as HTMLElement, e.key)
    // (From the first of a row, left goes on to the sections.)
    if (!to && e.key === 'ArrowLeft') return
    e.preventDefault()
    e.stopPropagation()
    to?.focus()
  }
  return (
    <div className={cn('flex min-h-0 flex-1 gap-5', isUnder && 'flex-col gap-3')}>
      <div className="-m-1 min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain p-1">
        <div onKeyDown={onKey} className={cn('grid gap-2', isLarge ? 'grid-cols-[repeat(auto-fill,minmax(4.25rem,1fr))]' : 'grid-cols-[repeat(auto-fill,minmax(3rem,1fr))]')}>
          {kinds.map(({ name, picture }, i) =>
            metOf[i].length ? (
              <GlassButton
                key={entries[i][0]}
                size="lg"
                aria-label={name}
                aria-pressed={i === at}
                className={cn('relative w-full min-w-0 !px-0', height, i === at && CHOSEN)}
                onFocus={() => setPicked(i)}
                onClick={() => setPicked(i)}
              >
                <QualityMark q={metOf[i].at(-1)} isOn={i === at} />
                {picture()}
              </GlassButton>
            ) : (
              <GlassButton key={entries[i][0]} size="lg" disabled aria-label={t('weat.codex.locked')} className={cn('w-full min-w-0 !px-0', height)}>
                <Picture src={UNKNOWN_ICON} className={isLarge ? 'size-12' : 'size-8'} />
              </GlassButton>
            ),
          )}
        </div>
      </div>
      {at >= 0 && (
        <div aria-live="polite" className={cn('shrink-0 overflow-y-auto overscroll-contain border-current/10', isUnder ? 'h-64 border-t pt-2' : 'w-58 border-l pl-5')}>
          {kinds[at].graded ? <GradedFacts kind={kinds[at].graded} met={metOf[at]} isInTwo={isUnder} /> : <Details name={kinds[at].name} facts={kinds[at].facts()} isInTwo={isUnder} />}
        </div>
      )}
    </div>
  )
}

const ICONS: Record<CodexSection['key'], IconSvgElement> = {
  robot: Robot01Icon,
  vehicle: BicycleIcon,
  weapon: BaseballBatIcon,
  gun: GunIcon,
  ammo: BulletIcon,
  medicine: FirstAidKitIcon,
  food: Apple01Icon,
  clothing: TShirtIcon,
  material: NutIcon,
  effect: HeartPulseIcon,
}

export function CodexDialog({ open, onOpenChange, codex, play, pictureOf }: { open: boolean; onOpenChange: (open: boolean) => void; codex: readonly CodexEntry[]; play: Play; pictureOf: PictureOf }) {
  const met = new Set(codex)
  const count = (entries: readonly CodexEntry[]) => <Count n={entries.filter((e) => met.has(e)).length} of={entries.length} />
  return (
    <PanesDialog
      name="codex"
      open={open}
      onOpenChange={onOpenChange}
      title={t('weat.codex.title')}
      note={count(CODEX_ENTRIES)}
      sections={CODEX.map((section) => ({ key: section.key, name: kindName(section.key), icon: ICONS[section.key], note: count(entriesOf(section)), isFilled: true, content: <Kinds {...{ section, met, play, pictureOf }} /> }))}
    />
  )
}
