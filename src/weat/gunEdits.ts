// The guns' numbers, as edited on Weat's own admin page (components/WeatAdmin.tsx): what may be set of each, and what is
// put in place of the numbers there are (guns.json, as guns.ts, shops.ts and loot.ts have them), on the server and on every page alike. (What it costs
// is with all other prices: economy.ts.) Only what is
// not as it was is kept (worker/weatGuns.ts): a gun, or a number, new in the code is there to edit by itself.

import { forgetGear, type GearKind } from './gear'
import { GUNS, type Gun, type GunBox, type GunKind, RANGE_CAP } from './guns'
import { BOXES } from './loot'
import { LACKS, lackOf } from './shops'

/** `isShare`: kept as a share of 1, and told in hundredths. `isRate`: kept as the seconds between one and the next, and told as how many a minute. `isSwitch`: on (1) or off (0). `cap`: the game goes no further, whatever is set. */
type Of = { name: string; unit?: string; min: number; max: number; isWhole?: boolean; isShare?: boolean; isRate?: boolean; isSwitch?: boolean; cap?: number }
type GunField = Of & { read: (k: GunKind) => number; write: (k: GunKind, v: number) => void }

/** The guns' own numbers. */
type Numbers = { [K in keyof Gun]-?: NonNullable<Gun[K]> extends number ? K : never }[keyof Gun]
const own = (key: Numbers, of: Of): GunField => ({ ...of, read: (k) => (GUNS[k] as Gun)[key] ?? 0, write: (k, v) => void ((GUNS[k] as Gun)[key] = v) })
/** How often it is among what a kind of box holds, against all else in it. */
const inBox = (box: GunBox, name: string): GunField => {
  const shares: Partial<Record<GunKind, number>> = BOXES[box].shares as Partial<Record<GearKind, number>>
  return { name: `${name}权重`, min: 0, max: 100, read: (k) => shares[k] ?? 0, write: (k, v) => void (shares[k] = v) }
}

/** What may be set of a gun, in the order it is shown in, by what it is for. */
export const GUN_FIELD_GROUPS = [
  {
    name: '威力',
    fields: {
      damage: own('damage', { name: '单发伤害', min: 1, max: 10_000 }),
      pellets: own('pellets', { name: '弹丸数', min: 1, max: 30, isWhole: true }),
      through: own('through', { name: '贯穿目标数', min: 1, max: 50, isWhole: true }),
      push: own('push', { name: '击退', min: 0, max: 20 }),
      recoil: own('recoil', { name: '后坐力', unit: '焦耳', min: 0, max: 500 }),
    },
  },
  {
    name: '精准与距离',
    fields: {
      spreadDeg: own('spreadDeg', { name: '散布', unit: '度', min: 0, max: 45 }),
      airMiss: own('airMiss', { name: '空中未命中率', isShare: true, unit: '%', min: 0, max: 1 }),
      range: own('range', { name: '机械瞄具射程', unit: '米', min: 1, max: 5000 }),
      rangeMost: own('rangeMost', { name: '最大射程', unit: '米', min: 1, max: 5000, cap: RANGE_CAP }),
      muzzleV: own('muzzleV', { name: '枪口初速', unit: '米/秒', min: 50, max: 3000 }),
    },
  },
  {
    name: '射速与弹匣',
    fields: {
      isAutomatic: { name: '全自动', isSwitch: true, isWhole: true, min: 0, max: 1, read: (k) => +!!(GUNS[k] as Gun).isAutomatic, write: (k, v) => void ((GUNS[k] as Gun).isAutomatic = !!v) },
      everyS: own('everyS', { name: '射速', unit: '发/分', min: 0.05, max: 10, isRate: true }),
      holds: own('holds', { name: '弹匣容量', unit: '发', min: 1, max: 1000, isWhole: true }),
      reloadS: own('reloadS', { name: '装填时间', unit: '秒', min: 0.1, max: 30 }),
    },
  },
  {
    name: '重量、耐久与枪声',
    isSeldom: true,
    fields: {
      kg: own('kg', { name: '重量', unit: '千克', min: 0.01, max: 100 }),
      hits: own('hits', { name: '耐久度', unit: '发', min: 1, max: 1_000_000, isWhole: true }),
      heard: own('heard', { name: '枪声传播', unit: '米', min: 0, max: 200 }),
    },
  },
  {
    name: '稀有程度',
    isSeldom: true,
    fields: {
      lack: { name: '枪店缺货率', isShare: true, unit: '%', min: 0, max: 1, read: lackOf, write: (k, v) => void (LACKS[k] = v) },
      locker: inBox('locker', '储物柜'),
      evidence: inBox('evidence', '证物柜'),
      equipment: inBox('equipment', '警用装备柜'),
      trunk: inBox('trunk', '停放车辆后备箱'),
      carTrunk: inBox('carTrunk', '逃难车辆后备箱'),
    },
  },
] as const satisfies readonly { name: string; /** Seldom changed. */ isSeldom?: boolean; fields: Record<string, GunField> }[]

type KeyOf<G> = G extends { fields: infer F } ? keyof F : never
export type GunFieldKey = KeyOf<(typeof GUN_FIELD_GROUPS)[number]>
export const GUN_FIELDS = Object.assign({}, ...GUN_FIELD_GROUPS.map((g) => g.fields)) as Record<GunFieldKey, GunField>
export const GUN_FIELD_KEYS = Object.keys(GUN_FIELDS) as GunFieldKey[]
export const GUN_KINDS = Object.keys(GUNS) as GunKind[]

export type GunNumbers = Record<GunFieldKey, number>
/** What is not as it was, of the guns that are not. */
export type GunEdits = Partial<Record<GunKind, Partial<GunNumbers>>>

const numbersNow = () => Object.fromEntries(GUN_KINDS.map((k) => [k, Object.fromEntries(GUN_FIELD_KEYS.map((f) => [f, GUN_FIELDS[f].read(k)]))])) as Record<GunKind, GunNumbers>
/** As they are in the code. (Read as this is loaded: before anything is edited.) */
export const GUN_DEFAULTS: Readonly<Record<GunKind, Readonly<GunNumbers>>> = numbersNow()

export const isGunNumber = (field: GunFieldKey, v: unknown): v is number => {
  const { min, max, isWhole } = GUN_FIELDS[field]
  return typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max && (!isWhole || Number.isInteger(v))
}

const isPlain = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
/** Edits as they are kept: what is as it was left out; or null if they are none. `isKept`: kept before, by a version that may have known others: what is not known, or no longer may be, is left out too. */
export function gunEditsOf(v: unknown, isKept = false): GunEdits | null {
  if (!isPlain(v)) return null
  const edits: GunEdits = {}
  for (const [kind, numbers] of Object.entries(v)) {
    const isGun = Object.hasOwn(GUNS, kind) && isPlain(numbers)
    if (!isGun && !isKept) return null
    if (!isGun) continue
    const gun: Partial<GunNumbers> = {}
    for (const [field, n] of Object.entries(numbers)) {
      const isKnown = Object.hasOwn(GUN_FIELDS, field) && isGunNumber(field as GunFieldKey, n)
      if (!isKnown && !isKept) return null
      if (isKnown && n !== GUN_DEFAULTS[kind as GunKind][field as GunFieldKey]) gun[field as GunFieldKey] = n as number
    }
    if (Object.keys(gun).length) edits[kind as GunKind] = gun
  }
  return edits
}

/** From now on the guns are as edited, and as they were in all else. */
export function setGunEdits(edits: GunEdits) {
  for (const k of GUN_KINDS) for (const f of GUN_FIELD_KEYS) GUN_FIELDS[f].write(k, edits[k]?.[f] ?? GUN_DEFAULTS[k][f])
  forgetGear()
}

/** A number as it is told and typed, and back; a rate is told in whole ones where it is a fast one. */
export function gunTold(field: GunFieldKey, v: number) {
  const { isShare, isRate } = GUN_FIELDS[field]
  return isShare ? +(v * 100).toFixed(4) : isRate ? +(60 / v).toFixed(60 / v < 100 ? 1 : 0) : v
}
export function gunKept(field: GunFieldKey, told: number) {
  const { isShare, isRate } = GUN_FIELDS[field]
  return isShare ? +(told / 100).toFixed(6) : isRate ? +(60 / told).toFixed(4) : told
}
export const gunTextOf = (field: GunFieldKey, v: number) => `${gunTold(field, v)}`
/** What was typed, as a number for that gun; null if it may not be that. */
export function gunNumberFrom(kind: GunKind, field: GunFieldKey, text: string): number | null {
  const typed = text.trim()
  const was = GUN_DEFAULTS[kind][field]
  // (A share, and a rate, is told rounded: untouched, it stays all it is.)
  if (typed === gunTextOf(field, was)) return was
  const v = /^\d*\.?\d+$/.test(typed) ? gunKept(field, +typed) : NaN
  return isGunNumber(field, v) ? v : null
}
