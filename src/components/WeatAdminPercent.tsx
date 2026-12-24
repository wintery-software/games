import { useEffect, useState } from 'react'

import { InputGroup, InputGroupAddon, InputGroupInput, InputGroupText } from '@/components/ui/input-group'
import { Slider } from '@/components/ui/slider'

// A share in whole hundredths on Weat's admin page, drawn along a slider or typed beside it; and the two ends of a range.

/** Typed: taken as soon as it is a number within bounds; else it goes back to what it was. */
export function PercentInput({ label, value, min, max, onValue }: { label: string; value: number; min: number; max: number; onValue: (v: number) => void }) {
  const [text, setText] = useState(`${value}`)
  useEffect(() => setText((was) => (/^[+-]?\d+$/.test(was.replace('−', '-')) && Number(was.replace('−', '-')) === value ? was : `${value}`)), [value])
  const read = (typed: string) => {
    setText(typed)
    const plain = typed.trim().replace(/[−－]/, '-').replace('＋', '+')
    const v = Number(plain)
    if (/^[+-]?\d+$/.test(plain) && v >= min && v <= max) onValue(v)
  }
  return (
    <InputGroup className="w-20 shrink-0">
      {/* (No keyboard of digits: an iPhone's has no minus.) */}
      <InputGroupInput aria-label={label} inputMode="text" autoComplete="off" className="tabular-nums" value={text} onChange={(e) => read(e.target.value)} onBlur={() => setText(`${value}`)} />
      <InputGroupAddon align="inline-end">
        <InputGroupText>%</InputGroupText>
      </InputGroupAddon>
    </InputGroup>
  )
}

export function PercentSlider({ label, value, most, onValue }: { label: string; value: number; most: number; onValue: (v: number) => void }) {
  return (
    <div className="flex items-center gap-4">
      <Slider aria-label={label} min={-most} max={most} step={1} value={[value]} onValueChange={(v) => onValue(Array.isArray(v) ? v[0] : (v as number))} />
      <PercentInput label={label} value={value} min={-most} max={most} onValue={onValue} />
    </div>
  )
}

export function PercentRange({ label, low, high, most, onValue }: { label: string; low: number; high: number; most: number; onValue: (low: number, high: number) => void }) {
  return (
    <div className="flex items-center gap-4">
      <PercentInput label={`${label}：最低`} value={low} min={-most} max={high} onValue={(v) => onValue(v, high)} />
      <Slider aria-label={label} min={-most} max={most} step={1} value={[low, high]} onValueChange={(v) => Array.isArray(v) && onValue(v[0], v[1])} />
      <PercentInput label={`${label}：最高`} value={high} min={low} max={most} onValue={(v) => onValue(low, v)} />
    </div>
  )
}
