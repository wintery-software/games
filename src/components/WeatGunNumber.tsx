import { type ComponentProps } from 'react'
import { RotateCcw } from 'lucide-react'
import { cn } from 'cn'

import { Button } from '@/components/ui/button'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { InputGroup, InputGroupAddon, InputGroupInput, InputGroupText } from '@/components/ui/input-group'
import { Slider } from '@/components/ui/slider'
import { GUN_DEFAULTS, GUN_FIELDS, GUN_KINDS, type GunFieldKey, gunNumberFrom, gunTextOf, gunTold } from '@/weat/gunEdits'
import type { GunKind } from '@/weat/guns'

/** A slider goes from so much under the least that any gun has to so much over the most; one whose ends are so many times apart goes by times. (What is typed may be beyond it.) */
const UNDER = 0.5
const OVER = 1.5
const WIDE_TIMES = 12
const STEPS = 200
/** As the slider's thumb is wide (px): its middle goes no nearer the ends than half of it. */
const THUMB_PX = 16

/** Between which numbers a field's slider goes, as they are told, and where on it one is (0 to 1), and back. */
const slides = new Map<GunFieldKey, ReturnType<typeof slideOf>>()
function slideOf(field: GunFieldKey) {
  const { min, max, isWhole } = GUN_FIELDS[field]
  const all = GUN_KINDS.map((k) => gunTold(field, GUN_DEFAULTS[k][field]))
  const ends = [gunTold(field, min), gunTold(field, max)].sort((a, b) => a - b)
  const low = Math.max(ends[0], Math.min(...all) * UNDER)
  const high = Math.min(ends[1], Math.max(1, Math.max(...all) * OVER))
  const isByTimes = low > 0 && high / low > WIDE_TIMES
  return {
    at: (v: number) => Math.max(0, Math.min(1, isByTimes ? Math.log(v / low) / Math.log(high / low) : (v - low) / (high - low))),
    /** (In numbers one would write: two digits, or a half of the second; whole ones from ten on.) */
    from: (at: number) => {
      const v = isByTimes ? low * (high / low) ** at : low + (high - low) * at
      const second = 10 ** (Math.floor(Math.log10(Math.max(1e-3, isByTimes ? v : high))) - 1)
      const step = isWhole || v >= 10 ? Math.max(1, second / 2) : second / 2
      return Math.max(ends[0], Math.min(ends[1], +(Math.round(v / step) * step).toFixed(4)))
    },
  }
}
const slideFor = (field: GunFieldKey) => slides.get(field) ?? slides.set(field, slideOf(field)).get(field)!

/** One of a gun's numbers: a slider with what it was marked on it, the number itself to be typed, and how far it is from what it was. */
export function GunNumber({ kind, f, name, text, errors, onBlur, onChange }: { kind: GunKind; f: GunFieldKey; name: string; text: string; errors: ComponentProps<typeof FieldError>['errors'] | null; onBlur: () => void; onChange: (text: string) => void }) {
  const { name: label, unit } = GUN_FIELDS[f]
  const id = `weat-gun-${f}`
  const was = GUN_DEFAULTS[kind][f]
  const v = gunNumberFrom(kind, f, text)
  const slide = slideFor(f)
  const [told, toldWas] = [v === null ? gunTold(f, was) : gunTold(f, v), gunTold(f, was)]
  const more = v !== null && toldWas ? Math.round((told / toldWas - 1) * 100) : 0
  const mark = slide.at(toldWas)
  return (
    <Field data-invalid={!!errors} className="gap-1">
      <div className="grid grid-cols-[1fr_auto_1.75rem] items-center gap-x-2 @2xl:gap-x-1.5">
        <FieldLabel htmlFor={id} className="min-w-0">
          <span className="truncate">{label}</span>
          {more !== 0 && <span className="font-mono text-xs font-normal text-muted-foreground">{`${more > 0 ? '+' : '−'}${Math.abs(more)}%`}</span>}
        </FieldLabel>
        <InputGroup className="h-7 w-28 border-transparent bg-transparent not-focus-within:not-has-aria-invalid:hover:border-input">
          <InputGroupInput id={id} name={name} inputMode="decimal" autoComplete="off" aria-invalid={!!errors} className="px-2 text-right font-mono" value={text} onBlur={onBlur} onChange={(e) => onChange(e.target.value)} />
          <InputGroupAddon align="inline-end" className="w-11 justify-start pl-0">
            {unit && <InputGroupText>{unit}</InputGroupText>}
          </InputGroupAddon>
        </InputGroup>
        <Button type="button" variant="ghost" size="icon-sm" className={cn(v === was && 'invisible')} aria-label={`${label}恢复默认值 ${gunTextOf(f, was)}`} title={`默认值 ${gunTextOf(f, was)}`} onClick={() => onChange(gunTextOf(f, was))}>
          <RotateCcw />
        </Button>
      </div>
      <div className="relative py-1.5">
        <Slider aria-label={label} min={0} max={STEPS} value={[Math.round(slide.at(told) * STEPS)]} onValueChange={(to) => onChange(`${slide.from((Array.isArray(to) ? to[0] : to) / STEPS)}`)} />
        <span aria-hidden="true" className="absolute bottom-0 h-1.5 w-0.5 -translate-x-1/2 rounded-full bg-muted-foreground" style={{ left: `calc(${THUMB_PX / 2}px + ${mark} * (100% - ${THUMB_PX}px))` }} />
      </div>
      {errors && <FieldError errors={errors} />}
    </Field>
  )
}
