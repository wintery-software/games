// The settings the games' pictures are made with. Each has its default as a constant in the code (a knob,
// below), and a JSON file in src/settings may set it otherwise: what the file says goes over the default.
// Each file has a JSON Schema beside it, made from the knobs (see schemaFor): the build and the tests fail
// on a file that does not keep to it (see scripts/settings.mjs and test/settings.test.ts).
//
// On the dev server, or a local build made with PUBLIC_DEV_PANEL_ENABLED=1 (.env), a panel (see DevPanel.tsx)
// changes the settings as the game runs, and writes them to their file. Only the engine's settings: nothing here paints light on (see CLAUDE.md).

import type { ReactNode } from 'react'

/** `switch`: an on/off setting, 0 or 1 (min 0, max 1, step 1), shown on the panel as a switch. */
export type Knob = { label: string; group: string; value: number; min: number; max: number; step: number; switch?: true }

/** Something the panel can do for the game besides its settings (a button). */
export type DevAction = { label: string; title?: string; run: () => void }

export type Tunable<K extends string = string> = {
  /** Its file's name in src/settings (without .json), and what the panel heads it with. */
  name: string
  title: string
  knobs: Record<K, Knob>
  /** The defaults, the knobs' constants. */
  defaults: Record<K, number>
  /** The values in its file now: the defaults, with what the file sets over them. */
  saved: Record<K, number>
  /** The values now: as saved, or as last changed on the panel. */
  values: Record<K, number>
  set(k: K, v: number): void
  /** Calls `fn` with each setting that changes, until the returned function is called. */
  on(fn: (k: K) => void): () => void
  /** Writes the values now into its file (on this machine only: see scripts/settings.mjs): what differs from the defaults. */
  save(): Promise<void>
}

/** What a game hands the panel: its own settings, and anything else it can do. */
export type DevConfig = {
  tunables: Tunable[]
  actions?: DevAction[]
  /** The game's own part of the panel, over the settings (made once: the panel is drawn again with each new one). */
  sections?: ReactNode
  /** What every game's panel has and this one has no use for: the account's chips, the shared rendering settings. */
  without?: readonly ('chips' | 'rendering')[]
  /** Where it is until it is dragged, in a game that has something of its own at the top right: classes that set --dev-top, and its left or right. */
  at?: string
}

/** A settings file as it is read: the settings it sets, and the schema it keeps to. */
export type SettingsFile = { $schema?: string } & Record<string, unknown>

/** Where the panel writes a settings file (see scripts/settings.mjs). */
export const SAVE_PATH = '/api/settings/'

/** Settings from their knobs, with the file `file` (src/settings/<name>.json) over the defaults. */
export function tunable<K extends string>(name: string, title: string, knobs: Record<K, Knob>, file: SettingsFile): Tunable<K> {
  const keys = Object.keys(knobs) as K[]
  const defaults = Object.fromEntries(keys.map((k) => [k, knobs[k].value])) as Record<K, number>
  // The build has checked the file against its schema; a key not among the knobs is not taken.
  const saved = { ...defaults }
  for (const k of keys) if (typeof file[k] === 'number') saved[k] = file[k]
  const values = { ...saved }
  const listeners = new Set<(k: K) => void>()
  const t: Tunable<K> = {
    name,
    title,
    knobs,
    defaults,
    saved,
    values,
    set(k, v) {
      values[k] = v
      for (const fn of listeners) fn(k)
    },
    on(fn) {
      listeners.add(fn)
      return () => {
        listeners.delete(fn)
      }
    },
    async save() {
      const body: SettingsFile = { $schema: `./${name}.schema.json` }
      for (const k of keys) if (values[k] !== defaults[k]) body[k] = values[k]
      const res = await fetch(SAVE_PATH + name, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
      if (!res.ok) throw new Error(await res.text())
      Object.assign(saved, values)
    },
  }
  return t
}

/**
 * The JSON Schema a settings file keeps to: an object of only its knobs (and the schema's own name), each a
 * number within the knob's range, a whole number of its steps from zero. Nothing more, and nothing less
 * than its `$schema`.
 */
export function schemaFor(t: Pick<Tunable, 'name' | 'title' | 'knobs'>) {
  const properties: Record<string, object> = { $schema: { const: `./${t.name}.schema.json` } }
  for (const [k, knob] of Object.entries(t.knobs)) {
    properties[k] = { description: `${knob.group} · ${knob.label}（默认 ${knob.value}）`, type: 'number', minimum: knob.min, maximum: knob.max, multipleOf: knob.step }
  }
  return {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    $id: `https://games.wintery.io/settings/${t.name}.schema.json`,
    title: t.title,
    description: '盖过代码中默认值（常量）的设置：只写与默认值不同的项。',
    type: 'object',
    properties,
    required: ['$schema'],
    additionalProperties: false,
  }
}
