// The buildings that Weat's land has otherwise than OpenStreetMap, or might (scripts/weat-map.py, `checks`): each looked
// through on its admin page (components/WeatAdminMap.tsx), and there decided. What is decided is kept by the server
// (worker/weatChecks.ts), and the land has it once it is made anew (scripts/weat-verdicts.mjs).

export type Ring = readonly (readonly [x: number, z: number])[]
export const CHECK_KINDS = ['new', 'joined', 'moved', 'height', 'kind', 'gone'] as const
/** One that is missing, a part that is, one that lies elsewhere, one of another height, one of another kind, and one that stands no longer. */
export type CheckKind = (typeof CHECK_KINDS)[number]
/** As the admin screens call them. */
export const CHECK_NAMES: Record<CheckKind, string> = { new: '缺失建筑', joined: '缺失的扩建部分', moved: '位置偏移', height: '高度有误', kind: '类型有误', gone: '已拆除' }

/** `id`: its kind, and which it is. In metres, as all of the world. */
export type MapCheck = {
  id: string
  x: number
  z: number
  area: number
  shape: Ring
  /** Where it was, if it is moved. */
  was?: Ring
  high?: number
  /** Who else has it. */
  by?: string
  /** Told after looking at it, not measured. */
  isByHand?: true
  /** The land is to have it unless it is decided otherwise. */
  isSure?: true
  /** The land as it is has it. */
  isIn?: true
}
/** True: it is so; false: it is not; a number: it is, and so high (m). */
export type Verdict = boolean | number
export type Verdicts = Readonly<Record<string, Verdict>>

export const kindOf = ({ id }: Pick<MapCheck, 'id'>) => id.slice(0, id.indexOf('/')) as CheckKind
/** Of these it is not known how high they are: whoever says it is so tells it. */
export const wantsHeight = (c: MapCheck) => kindOf(c) === 'height' && c.high === undefined

export const [LEAST_HIGH, MOST_HIGH] = [2, 200]
const MOST = 20_000
const NAME = new RegExp(`^(${CHECK_KINDS.join('|')})/(\\d{1,14}|-?\\d{1,6},-?\\d{1,6})$`)
/** What was sent, if it is that. */
export function verdictsOf(v: unknown): Verdicts | null {
  if (typeof v !== 'object' || !v || Array.isArray(v)) return null
  const all = Object.entries(v)
  const isFine = ([id, is]: [string, unknown]) => NAME.test(id) && (typeof is === 'boolean' || (typeof is === 'number' && id.startsWith('height/') && is >= LEAST_HIGH && is <= MOST_HIGH))
  return all.length <= MOST && all.every(isFine) ? (v as Verdicts) : null
}

/** open: no one has decided yet; coming, going: decided, and the land is still to be made so; in: the land has it; out: it stays without. */
export type CheckState = 'open' | 'coming' | 'going' | 'in' | 'out'
export function stateOf(c: MapCheck, verdict: Verdict | undefined): CheckState {
  if (verdict === undefined) return c.isIn ? 'in' : c.isSure ? 'coming' : 'open'
  if (verdict === false) return c.isIn ? 'going' : 'out'
  return c.isIn && (typeof verdict !== 'number' || verdict === c.high) ? 'in' : 'coming'
}
