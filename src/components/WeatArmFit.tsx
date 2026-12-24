import { type DragEvent, useMemo } from 'react'
import { cn } from 'cn'
import { X } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableRow } from '@/components/ui/table'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { Part } from '@/components/WeatAdminParts'
import { QUALITY_TEXT } from '@/components/weatQuality'
import { richOf, t } from '@/i18n'
import { affixCategory, affixesMost, affixQuality } from '@/weat/affixes'
import { toldBy } from '@/weat/gains'
import { type Fit, fitFor, fitted, isGunKind, numbersOf, type Of, partsFor, plainOf } from '@/weat/preview/held'
import { QUALITIES, type Quality } from '@/weat/quality'
import { affixName, categoryName, named } from '@/weat/say'
import { type Armed, isWeaponAffix, statName, statOf, type StatId, type WeaponAffixId } from '@/weat/weaponAffixes'

/** What a part is dragged as: it is dropped on the weapon, or off it. */
const DRAGGED = 'application/x-weat-affix'
const dragged = (id: WeaponAffixId) => ({ draggable: true, onDragStart: (e: DragEvent) => (e.dataTransfer.setData(DRAGGED, id), (e.dataTransfer.effectAllowed = 'move')) })
/** Where a part may be dropped, and what comes of it. */
export const dropsPart = (onPart: (id: WeaponAffixId) => void) => ({
  onDragOver: (e: DragEvent) => e.dataTransfer.types.includes(DRAGGED) && e.preventDefault(),
  onDrop: (e: DragEvent) => {
    const id = e.dataTransfer.getData(DRAGGED)
    if (!isWeaponAffix(id)) return
    e.preventDefault()
    onPart(id)
  },
})

const qualityName = (q: Quality) => t(`weat.quality.${q}`)
const QUALITY_ITEMS = QUALITIES.map((q) => ({ value: q, label: qualityName(q) }))

/** What a weapon is tried with: how good it is, and its parts, put on by dragging or a press, by the rules of the workbench (weat/preview/held.ts); and what its numbers come to with them. */
export function WeatArmFit({ kind, edits, fit: asked, partsQ, onPartsQ, onFit }: Of & { /** How good a part is as it is put on. */ partsQ: Quality; onPartsQ: (q: Quality) => void; onFit: (fit: Fit) => void }) {
  const of = useMemo((): Of => ({ kind, edits, fit: fitFor({ kind, edits, fit: asked }) }), [kind, edits, asked])
  const { q, affixes } = of.fit
  const is = isGunKind(kind) ? 'gun' : 'weapon'
  const plain = plainOf(of)
  const byCategory = [...Map.groupBy(partsFor(of), (id) => affixCategory(id)!)]
  const put = (id: WeaponAffixId, partQ = partsQ) => {
    const to = fitted(of, id, partQ)
    if (to) onFit(to)
  }
  const take = (id: string) => onFit({ q, affixes: affixes.filter((a) => a.id !== id) })
  const lasts = affixes.some(({ id }) => !fitted({ ...of, fit: { q: 4, affixes: [] } }, id as WeaponAffixId, 0))
  return (
    <Part
      name="词条"
      action={
        <Button type="button" variant="outline" disabled={!affixes.length} onClick={() => onFit({ q, affixes: [] })}>
          全部移除
        </Button>
      }
    >
      <div className="grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-2 text-sm">
        <span className="whitespace-nowrap">武器稀有度</span>
        <Qualities name="武器稀有度" value={q} isOff={(to) => affixesMost(is, to) < affixes.length || (to === 4 && lasts)} onValue={(to) => onFit({ q: to, affixes })} />
        <span className="whitespace-nowrap">词条稀有度</span>
        <Qualities name="词条稀有度" value={partsQ} onValue={onPartsQ} />
      </div>
      <ul aria-label="已装配的词条" className="flex flex-col gap-2" {...dropsPart(put)}>
        {affixes.map((a) => {
          const id = a.id as WeaponAffixId
          const own = affixQuality(a)
          return (
            <li key={id} {...dragged(id)} className="flex cursor-grab items-start gap-2 rounded-lg border px-3 py-2 text-sm active:cursor-grabbing">
              <div className="min-w-0 grow">
                <div className={cn('leading-7 font-medium', QUALITY_TEXT[own])}>{affixName(id)}</div>
                <div className="flex flex-wrap gap-x-3">
                  {toldBy(plain, id, a.by).map(({ does, isWorse }, i) => (
                    <span key={i} className="text-muted-foreground">
                      {richOf(does, (by) => (
                        <span className={isWorse ? 'text-destructive' : 'text-good'}>{by}</span>
                      ))}
                    </span>
                  ))}
                </div>
              </div>
              <Select items={QUALITY_ITEMS} value={own} onValueChange={(to) => to !== null && put(id, to)}>
                <SelectTrigger size="sm" aria-label={`${affixName(id)}稀有度`}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="shadcn">
                  {QUALITY_ITEMS.map(({ value, label }) => (
                    <SelectItem key={value} value={value} className={QUALITY_TEXT[value]}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button type="button" variant="ghost" size="icon-sm" aria-label={`移除${affixName(id)}`} onClick={() => take(id)}>
                <X />
              </Button>
            </li>
          )
        })}
        {Array.from({ length: affixesMost(is, q) - affixes.length }, (_, i) => (
          <li key={i} className="rounded-lg border border-dashed px-3 py-2 text-sm leading-7 text-muted-foreground">
            未装配
          </li>
        ))}
      </ul>
      <div role="group" aria-label="可选词条" className="grid grid-cols-[auto_1fr] items-baseline gap-x-3 gap-y-2 text-sm" {...dropsPart(take)}>
        {byCategory.map(([category, ids]) => (
          <div key={category} className="contents">
            <span className="whitespace-nowrap text-muted-foreground">{categoryName(category)}</span>
            <div className="flex flex-wrap gap-1.5">
              {named(ids, affixName).map((id) => {
                const isOn = affixes.some((a) => a.id === id)
                const isOff = !isOn && !fitted(of, id, partsQ)
                return (
                  <Button key={id} type="button" size="sm" variant={isOn ? 'secondary' : 'outline'} aria-pressed={isOn} disabled={isOff} className={QUALITY_TEXT[partsQ]} onClick={() => (isOn ? take(id) : put(id))} {...(!isOff && dragged(id))}>
                    {affixName(id)}
                  </Button>
                )
              })}
            </div>
          </div>
        ))}
      </div>
      <Numbers from={plain} to={numbersOf(of)} />
    </Part>
  )
}

const Qualities = ({ name, value, isOff, onValue }: { name: string; value: Quality; isOff?: (q: Quality) => boolean; onValue: (q: Quality) => void }) => (
  <ToggleGroup value={[`${value}`]} onValueChange={([v]) => v && onValue(+v as Quality)} spacing={0} variant="outline" size="sm" aria-label={name}>
    {QUALITIES.map((q) => (
      <ToggleGroupItem key={q} value={`${q}`} disabled={isOff?.(q)} className={cn('group-data-[spacing=0]/toggle-group:px-1.5', QUALITY_TEXT[q])}>
        {qualityName(q)}
      </ToggleGroupItem>
    ))}
  </ToggleGroup>
)

/** In the order they are told; a chance only where there is any. */
const TOLD: readonly StatId[] = ['damage', 'rate', 'range', 'reach', 'spread', 'recoil', 'reload', 'holds', 'through', 'critical', 'rending', 'stunning', 'push', 'effort', 'kg', 'hits', 'heard', 'moreXp']
const GUN_ONLY: readonly StatId[] = ['range', 'spread', 'recoil', 'reload', 'holds', 'through', 'heard']
const MELEE_ONLY: readonly StatId[] = ['reach', 'stunning', 'effort']
const UNITS: Partial<Record<StatId, string>> = { range: '米', reach: '米', push: '米', heard: '米', reload: '秒', holds: '发', kg: '千克', spread: '度', recoil: '焦耳' }
function toldOf(g: Armed, stat: StatId): string {
  const { is, of } = statOf(stat)
  const v = of(g)
  if (is === 'chance') return `${Math.round(v * 100)}%`
  // (A gun's is told as it is edited, in shots a minute.)
  const n = stat === 'rate' && g.is === 'gun' ? v * 60 : v
  const text = n === Infinity ? '∞' : n.toLocaleString('zh-CN', { maximumFractionDigits: n < 10 ? 2 : n < 100 ? 1 : 0 })
  return stat === 'damage' && g.is === 'gun' && g.pellets > 1 ? `${text} × ${g.pellets}` : text
}
const unitOf = (g: Armed, stat: StatId) => (stat === 'rate' ? (g.is === 'gun' ? '发/分' : '次/秒') : UNITS[stat])
/** Its numbers without its parts, and with them. */
function Numbers({ from, to }: { from: Armed; to: Armed }) {
  const not = from.is === 'gun' ? MELEE_ONLY : GUN_ONLY
  return (
    <Table aria-label="装配后的数值">
      <TableBody>
        {TOLD.filter((stat) => !not.includes(stat) && (statOf(stat).is !== 'chance' || statOf(stat).of(to))).map((stat) => {
          const [was, now] = [toldOf(from, stat), toldOf(to, stat)]
          const isWorse = statOf(stat).of(to) < statOf(stat).of(from) !== !!statOf(stat).isLess
          return (
            <TableRow key={stat} className="hover:bg-transparent">
              <TableCell className="py-1.5 pl-0 text-muted-foreground">{t(statName(stat, from.is))}</TableCell>
              <TableCell className="py-1.5 pr-0 text-right tabular-nums">
                {was !== now && <span className="text-muted-foreground">{was} → </span>}
                <span className={cn(was !== now && (isWorse ? 'text-destructive' : 'text-good'))}>{now}</span>
                {unitOf(from, stat) && <span className="text-muted-foreground"> {unitOf(from, stat)}</span>}
              </TableCell>
            </TableRow>
          )
        })}
      </TableBody>
    </Table>
  )
}
