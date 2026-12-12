import { useState } from 'react'

import { DEFAULTS, KNOBS, type Key, setTuning, tuning } from '@/game/tuning'

// The dev server's panel for the look's settings (see tuning.ts): each changes the picture as it is moved,
// and is kept in this browser. Never on the built site (see where it is used).

const KEYS = Object.keys(KNOBS) as Key[]
const GROUPS = [...new Set(KEYS.map((k) => KNOBS[k].group))]

/** As many decimals as the knob's step has. */
function shown(k: Key, v: number) {
  const step = String(KNOBS[k].step)
  return v.toFixed(step.includes('.') ? step.split('.')[1].length : 0)
}

export default function DevPanel() {
  const [open, setOpen] = useState(false)
  const [values, setValues] = useState({ ...tuning })
  const [copied, setCopied] = useState(false)

  const set = (k: Key, v: number) => {
    setTuning(k, v)
    setValues((was) => ({ ...was, [k]: v }))
  }
  const changed = KEYS.filter((k) => values[k] !== DEFAULTS[k])

  return (
    <div
      className="fixed top-20 right-4 z-[60] w-[300px] rounded-xl bg-slate-950/85 text-[12px] text-slate-200 shadow-xl backdrop-blur"
      // The game's keys (arrows nudge the aim) stay off while a slider has them.
      onKeyDown={(e) => e.stopPropagation()}
      onKeyUp={(e) => e.stopPropagation()}
    >
      <button type="button" className="flex w-full items-center justify-between px-3 py-2 font-medium" onClick={() => setOpen(!open)}>
        <span>开发者面板{changed.length ? ` · 已修改 ${changed.length} 项` : ''}</span>
        <span>{open ? '收起' : '展开'}</span>
      </button>
      {open && (
        <div className="max-h-[70vh] overflow-y-auto px-3 pb-3">
          <div className="mb-2 flex flex-wrap gap-2 [&>button]:whitespace-nowrap">
            <button
              type="button"
              className="rounded-md bg-slate-800 px-2 py-1 hover:bg-slate-700 disabled:opacity-40"
              disabled={!changed.length}
              onClick={() => {
                const out = Object.fromEntries(changed.map((k) => [k, values[k]]))
                void navigator.clipboard.writeText(JSON.stringify(out, null, 2)).then(() => {
                  setCopied(true)
                  window.setTimeout(() => setCopied(false), 1200)
                })
              }}
            >
              {copied ? '已复制' : '复制修改项'}
            </button>
            <button type="button" className="rounded-md bg-slate-800 px-2 py-1 hover:bg-slate-700 disabled:opacity-40" disabled={!changed.length} onClick={() => changed.forEach((k) => set(k, DEFAULTS[k]))}>
              全部恢复默认值
            </button>
            <button type="button" className="rounded-md bg-slate-800 px-2 py-1 hover:bg-slate-700" title="在台呢上生成 100 杆的击球痕迹（刷新页面后清除）" onClick={() => (window as unknown as { stage?: { simulateMarks(n: number): void } }).stage?.simulateMarks(100)}>
              模拟 100 杆击球痕迹
            </button>
          </div>
          {GROUPS.map((group) => (
            <fieldset key={group} className="mb-2">
              <legend className="mb-1 text-[11px] tracking-wide text-slate-400">{group}</legend>
              {KEYS.filter((k) => KNOBS[k].group === group).map((k) => {
                const knob = KNOBS[k]
                const off = values[k] !== DEFAULTS[k]
                return (
                  <label key={k} className="mb-1 block">
                    <span className="flex justify-between">
                      <span className={off ? 'text-sky-300' : ''}>{knob.label}</span>
                      <span className="flex gap-2 tabular-nums">
                        {shown(k, values[k])}
                        {off && (
                          <button type="button" className="text-slate-400 hover:text-slate-100" title={`恢复默认值 ${shown(k, DEFAULTS[k])}`} onClick={() => set(k, DEFAULTS[k])}>
                            ↺
                          </button>
                        )}
                      </span>
                    </span>
                    <input type="range" className="w-full accent-sky-400" min={knob.min} max={knob.max} step={knob.step} value={values[k]} onChange={(e) => set(k, Number(e.target.value))} />
                  </label>
                )
              })}
            </fieldset>
          ))}
        </div>
      )}
    </div>
  )
}
