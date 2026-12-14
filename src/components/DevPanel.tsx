import { useState } from 'react'

import { fpsShown, setFpsShown } from '@/game/devFps'
import type { DevConfig, Tunable } from '@/game/tunable'

// The dev server's panel, the same for every game (GameBase puts it up): the settings every game shares and
// the game's own (see tunable.ts), each changing the picture as it is moved; saved into their files in
// src/settings, or put back to the defaults there; and the game's own actions. Never on the built site.

type Values = Record<string, Record<string, number>>

const read = (tunables: Tunable[]): Values => Object.fromEntries(tunables.map((t) => [t.name, { ...t.values }]))

export default function DevPanel({ config }: { config: DevConfig }) {
  const { tunables, actions = [] } = config
  const [open, setOpen] = useState(false)
  const [values, setValues] = useState(() => read(tunables))
  const [, setSaved] = useState(0)
  const [status, setStatus] = useState('')
  const [fps, setFps] = useState(fpsShown)

  const set = (t: Tunable, k: string, v: number) => {
    t.set(k, v)
    setValues((was) => ({ ...was, [t.name]: { ...was[t.name], [k]: v } }))
  }
  const keys = (t: Tunable) => Object.keys(t.knobs)
  const unsaved = tunables.flatMap((t) => keys(t).filter((k) => values[t.name][k] !== t.saved[k]).map((k) => `${t.name}.${k}`))
  const offDefault = tunables.some((t) => keys(t).some((k) => t.saved[k] !== t.defaults[k] || values[t.name][k] !== t.defaults[k]))

  const save = async (which: Tunable[]) => {
    setStatus('正在保存…')
    try {
      for (const t of which) await t.save()
      setSaved((n) => n + 1)
      setStatus('已保存')
    } catch (e) {
      setStatus(`保存失败：${e instanceof Error ? e.message : String(e)}`)
    }
  }
  const reset = () => {
    for (const t of tunables) for (const k of keys(t)) if (t.values[k] !== t.defaults[k]) t.set(k, t.defaults[k])
    setValues(read(tunables))
    void save(tunables)
  }
  /** As many decimals as the knob's step has. */
  const shown = (step: number, v: number) => {
    const s = String(step)
    return v.toFixed(s.includes('e-') ? Number(s.split('e-')[1]) : s.includes('.') ? s.split('.')[1].length : 0)
  }
  const button = 'rounded-md bg-slate-800 px-2 py-1 hover:bg-slate-700 disabled:opacity-40'

  return (
    <div
      className="fixed top-[calc(env(safe-area-inset-top)+64px)] right-2 z-[60] w-[min(300px,calc(100vw-16px))] rounded-xl bg-slate-950/85 text-[12px] text-slate-200 shadow-xl backdrop-blur"
      // The game's keys (arrows nudge the aim) stay off while a slider has them.
      onKeyDown={(e) => e.stopPropagation()}
      onKeyUp={(e) => e.stopPropagation()}
    >
      <button type="button" className="flex w-full items-center justify-between px-3 py-2 font-medium" onClick={() => setOpen(!open)}>
        <span>开发者面板{unsaved.length ? ` · 未保存 ${unsaved.length} 项` : ''}</span>
        <span>{open ? '收起' : '展开'}</span>
      </button>
      {open && (
        <div className="max-h-[70vh] overflow-y-auto px-3 pb-3">
          <div className="mb-2 flex flex-wrap items-center gap-2 [&>button]:whitespace-nowrap">
            <button type="button" className={button} disabled={!unsaved.length} title="写入 src/settings 中的 JSON 文件" onClick={() => void save(tunables.filter((t) => keys(t).some((k) => values[t.name][k] !== t.saved[k])))}>
              保存
            </button>
            <button type="button" className={button} disabled={!offDefault} title="全部改回代码中的默认值，并写入 JSON 文件" onClick={reset}>
              恢复默认值
            </button>
            <button
              type="button"
              className={button}
              onClick={() => {
                setFpsShown(!fps)
                setFps(!fps)
              }}
            >
              {fps ? '隐藏帧率' : '显示帧率'}
            </button>
            {actions.map((a) => (
              <button key={a.label} type="button" className={button} title={a.title} onClick={a.run}>
                {a.label}
              </button>
            ))}
            {status && <span className="text-slate-400">{status}</span>}
          </div>
          {tunables.map((t) => {
            const groups = [...new Set(keys(t).map((k) => t.knobs[k].group))]
            return (
              <section key={t.name} className="mb-3">
                <h2 className="mb-1 font-medium text-slate-100">
                  {t.title} <span className="font-normal text-slate-500">src/settings/{t.name}.json</span>
                </h2>
                {groups.map((group) => (
                  <fieldset key={group} className="mb-2">
                    <legend className="mb-1 text-[11px] tracking-wide text-slate-400">{group}</legend>
                    {keys(t)
                      .filter((k) => t.knobs[k].group === group)
                      .map((k) => {
                        const knob = t.knobs[k]
                        const v = values[t.name][k]
                        const off = v !== t.defaults[k]
                        return (
                          <label key={k} className="mb-1 block">
                            <span className="flex justify-between">
                              <span className={off ? 'text-sky-300' : ''}>
                                {knob.label}
                                {v !== t.saved[k] ? ' •' : ''}
                              </span>
                              <span className="flex gap-2 tabular-nums">
                                {shown(knob.step, v)}
                                {off && (
                                  <button type="button" className="text-slate-400 hover:text-slate-100" title={`改回默认值 ${shown(knob.step, t.defaults[k])}`} onClick={() => set(t, k, t.defaults[k])}>
                                    ↺
                                  </button>
                                )}
                              </span>
                            </span>
                            <input type="range" className="w-full accent-sky-400" min={knob.min} max={knob.max} step={knob.step} value={v} onChange={(e) => set(t, k, Number(e.target.value))} />
                          </label>
                        )
                      })}
                  </fieldset>
                ))}
              </section>
            )
          })}
        </div>
      )}
    </div>
  )
}
