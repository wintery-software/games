// Where players' code runs: each code stone's in a QuickJS of its own (a JavaScript engine compiled to WebAssembly),
// with nothing of this program in it but `send` (script.ts). It has a little memory, a little stack and a few steps a
// turn; past those it is stopped. It gets a view as JSON and answers asks as JSON: no object ever crosses.
//
// One kind of code is not stopped here: a single built-in call that runs for ever by itself. On the site this module
// is to run in a Worker of its own, which Cloudflare stops by its CPU limit; the world is not in it, and lives on.

import { newQuickJSWASMModuleFromVariant, type QuickJSContext, type QuickJSHandle, type QuickJSRuntime, type QuickJSWASMModule } from 'quickjs-emscripten-core'

import { PRELUDE, type Ask, type View } from './script'

/** What a stone's code may use: memory, stack (bytes), and how often the engine looks up in one turn (each about 10,000 steps). */
const MEMORY_MAX = 2 << 20
const STACK_MAX = 192 << 10
const LOOKS_MAX = 12
const FIRST_LOOKS_MAX = 60
/** The most asks heard in a turn. */
const ASKS_MAX = 24

/** A turn's end: what it asked for, and what went wrong (`isStuck`: it had to be stopped). */
export type Turn = { asks: Ask[]; error?: string; isStuck?: boolean }

type Live = { runtime: QuickJSRuntime; vm: QuickJSContext; looks: number; looksMax: number; asks: Ask[]; turn: QuickJSHandle | null }

export class Sandbox {
  private live = new Map<string, Live>()
  private constructor(private engine: QuickJSWASMModule) {}

  static async make(variant: Parameters<typeof newQuickJSWASMModuleFromVariant>[0]) {
    return new Sandbox(await newQuickJSWASMModuleFromVariant(variant))
  }

  has(id: string) {
    return this.live.has(id)
  }

  /** Runs a stone's code from its start: what it builds is among the asks. */
  start(id: string, code: string, view: View): Turn {
    this.end(id)
    const runtime = this.engine.newRuntime()
    runtime.setMemoryLimit(MEMORY_MAX)
    runtime.setMaxStackSize(STACK_MAX)
    const vm = runtime.newContext()
    const live: Live = { runtime, vm, looks: 0, looksMax: FIRST_LOOKS_MAX, asks: [], turn: null }
    runtime.setInterruptHandler(() => ++live.looks > live.looksMax)
    const send = vm.newFunction('send', (ask) => {
      if (live.asks.length < ASKS_MAX) live.asks.push(JSON.parse(vm.getString(ask)) as Ask)
    })
    vm.setProp(vm.global, 'send', send)
    send.dispose()
    this.live.set(id, live)
    const first = this.run(live, () => vm.evalCode(PRELUDE, 'world.js'), (turn) => (live.turn = turn))
    if (first.error) return this.stopped(id, first)
    // The view before the code: `me.tablet` and the like answer from its first line.
    const looked = this.step(id, view, FIRST_LOOKS_MAX, true)
    if (looked.error) return this.stopped(id, looked)
    const own = this.run(live, () => vm.evalCode(code, 'code.js'))
    if (own.error) return this.stopped(id, own)
    const built = this.step(id, view, FIRST_LOOKS_MAX)
    const all = { ...built, asks: [...own.asks, ...built.asks] }
    return built.error ? this.stopped(id, all) : all
  }

  /** One turn of a stone's code. */
  step(id: string, view: View, looks = LOOKS_MAX, isLook = false): Turn {
    const live = this.live.get(id)
    if (!live?.turn) return { asks: [] }
    live.looksMax = looks
    const { vm, turn } = live
    const end = this.run(live, () => {
      const json = vm.newString(JSON.stringify(view))
      try {
        return vm.callFunction(turn, vm.undefined, json, isLook ? vm.true : vm.false)
      } finally {
        json.dispose()
      }
    })
    if (end.isStuck) this.end(id)
    return end
  }

  /** The stone's code gone. */
  end(id: string) {
    const live = this.live.get(id)
    if (!live) return
    this.live.delete(id)
    try {
      live.turn?.dispose()
      live.vm.dispose()
      live.runtime.dispose()
    } catch {
      // (An engine stopped short of memory may not close cleanly.)
    }
  }

  private stopped(id: string, turn: Turn) {
    this.end(id)
    return { ...turn, asks: turn.asks.filter((a) => a.do === 'log') }
  }

  private run(live: Live, f: () => ReturnType<QuickJSContext['evalCode']>, keep?: (value: QuickJSHandle) => void): Turn {
    const { vm } = live
    live.looks = 0
    try {
      const r = f()
      const isStuck = live.looks > live.looksMax
      if (!r.error) {
        if (keep) keep(r.value)
        else r.value.dispose()
        const asks = live.asks
        live.asks = []
        return { asks }
      }
      const e = vm.dump(r.error) as { name?: string; message?: string; stack?: string } | string
      r.error.dispose()
      const asks = live.asks
      live.asks = []
      return { asks, isStuck, error: isStuck ? '运行时间过长，已停止' : errorText(e) }
    } catch (e) {
      live.asks = []
      return { asks: [], isStuck: true, error: `运行出错，已停止（${String((e as Error)?.message ?? e).slice(0, 80)}）` }
    }
  }
}

/** 第 3 行：foo is not defined */
function errorText(e: { name?: string; message?: string; stack?: string } | string) {
  if (typeof e !== 'object' || !e) return `错误：${String(e).slice(0, 200)}`
  const line = /code\.js:(\d+)/.exec(e.stack ?? '')?.[1]
  const said = /out of memory/i.test(e.message ?? '') || e.message === undefined ? '内存超出限制' : e.message
  return `${line ? `第 ${line} 行：` : ''}${said.slice(0, 200)}`
}
