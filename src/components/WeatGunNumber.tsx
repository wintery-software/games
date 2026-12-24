import { type ComponentProps } from 'react'

import { Button } from '@/components/ui/button'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { InputGroup, InputGroupAddon, InputGroupInput, InputGroupText } from '@/components/ui/input-group'
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from '@/components/ui/popover'
import { Slider } from '@/components/ui/slider'
import { Switch } from '@/components/ui/switch'
import { editOfValue } from '@/components/WeatAdminDraft'
import { Backs, Changed } from '@/components/WeatAdminParts'
import { GUN_DEFAULTS, GUN_FIELDS, GUN_KINDS, type GunFieldKey, gunNumberFrom, gunTextOf, gunTold } from '@/weat/gunEdits'
import type { GunKind } from '@/weat/guns'

/** A slider goes from so much under the least that any gun has to so much over the most; one whose ends are so many times apart goes by times. (What is typed may be beyond it.) */
const UNDER = 0.5
const OVER = 1.5
const WIDE_TIMES = 12
const STEPS = 200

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

/** One of a gun's numbers: how it stands among all guns', with a mark at what it is by default, and the number; pressed, it is changed beside it. */
export function GunNumber({ kind, f, kept, name, text, errors, onBlur, onChange }: { kind: GunKind; f: GunFieldKey; /** As it is kept. */ kept: number; name: string; text: string; errors: ComponentProps<typeof FieldError>['errors'] | null; onBlur: () => void; onChange: (text: string) => void }) {
  const { name: label, unit, isSwitch, cap = Infinity } = GUN_FIELDS[f]
  const id = `weat-gun-${f}`
  const was = GUN_DEFAULTS[kind][f]
  const v = gunNumberFrom(kind, f, text)
  const edit = editOfValue(v, kept, was)
  if (isSwitch)
    return (
      <div className="flex min-h-8 items-center gap-2 text-sm">
        <span className="mr-auto truncate">{label}</span>
        <Changed edit={edit} />
        <Switch aria-label={label} name={name} checked={!!v} onBlur={onBlur} onCheckedChange={(is) => onChange(is ? '1' : '0')} />
      </div>
    )
  const slide = slideFor(f)
  const [told, toldWas] = [gunTold(f, v ?? was), gunTold(f, was)]
  const more = toldWas ? Math.round((told / toldWas - 1) * 100) : 0
  return (
    <div className="grid grid-cols-[7.5rem_1fr_auto] items-center gap-3 text-sm">
      <span className="min-w-0">
        <span className="block truncate">{label}</span>
        {told > cap && (
          <span className="block text-xs text-muted-foreground tabular-nums">
            上限 {cap} {unit}
          </span>
        )}
      </span>
      <div aria-hidden className="relative h-1 rounded-full bg-muted">
        <div className="absolute inset-y-0 left-0 rounded-full bg-chosen" style={{ width: `${slide.at(told) * 100}%` }} />
        <div className="absolute -inset-y-1 w-0.5 -translate-x-1/2 rounded-full bg-muted-foreground ring-2 ring-card" style={{ left: `${slide.at(toldWas) * 100}%` }} />
      </div>
      <Popover>
        <PopoverTrigger render={<Button type="button" variant="outline" size="sm" className="min-w-24 justify-end tabular-nums" aria-label={`${label}：修改`} aria-invalid={!!errors} />}>
          <Changed edit={edit} />
          {text || '未填写'}
          {unit && <span className="text-muted-foreground">{unit}</span>}
        </PopoverTrigger>
        <PopoverContent align="end" className="shadcn">
          <div className="flex min-h-6 items-center gap-2">
            <PopoverTitle>{label}</PopoverTitle>
            {more !== 0 && <span className="text-sm text-muted-foreground tabular-nums">{`${more > 0 ? '+' : '-'}${Math.abs(more)}%`}</span>}
          </div>
          <Field data-invalid={!!errors} className="gap-1.5">
            <FieldLabel htmlFor={id} className="sr-only">
              {label}
            </FieldLabel>
            <InputGroup>
              <InputGroupInput id={id} name={name} inputMode="decimal" autoComplete="off" aria-invalid={!!errors} value={text} onBlur={onBlur} onChange={(e) => onChange(e.target.value)} />
              {unit && (
                <InputGroupAddon align="inline-end">
                  <InputGroupText>{unit}</InputGroupText>
                </InputGroupAddon>
              )}
            </InputGroup>
            {errors && <FieldError errors={errors} />}
          </Field>
          <Slider aria-label={label} min={0} max={STEPS} value={[Math.round(slide.at(told) * STEPS)]} onValueChange={(to) => onChange(`${slide.from((Array.isArray(to) ? to[0] : to) / STEPS)}`)} />
          <Backs
            was={v === kept || kept === was ? null : gunTextOf(f, kept)}
            preset={v === was ? null : gunTextOf(f, was)}
            onUndo={() => onChange(gunTextOf(f, kept))}
            onRestore={() => onChange(gunTextOf(f, was))}
          />
        </PopoverContent>
      </Popover>
    </div>
  )
}
