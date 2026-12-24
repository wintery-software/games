// What of Weat is made by hand, a piece at a time, and is not made anew by a change on its admin page: how a sign looks,
// what stands in a room, a thing's model, the paint of the cars, a picture in squares, a sound. (What a sign says, and a place's name on the
// map, follow the change by themselves: signs.ts, say.ts.) Each may be asked for anew: the tasks are kept by
// worker/weatAssets.ts and shown on the admin page (components/WeatAdminAssets.tsx). Claude makes them by
// scripts/weat-asset-maker.mjs, but for the sounds, which are astra's. An asset is known by its id: `sign/reeds`,
// `room/aid`, `gear/ak47`, `paint/cars`, `icon/menu/pack` (its group's and its own, iconList.ts), `sound/guns/ak47-shot`.

import type { Paged } from '../shared/paging'
import type { GearKind } from './gear'
import type { GunEdits, GunFieldKey, GunNumbers } from './gunEdits'
import type { GunKind } from './guns'

export const ASSET_KINDS = { icon: '图标', sign: '标志与招牌', room: '室内模型', gear: '物品模型', paint: '贴图', sound: '音效' } as const
export type AssetKind = keyof typeof ASSET_KINDS
export const kindOf = (asset: string) => asset.split('/')[0] as AssetKind
/** What it is of: a place, a kind of gear, a sound's name. */
export const subjectOf = (asset: string) => asset.slice(asset.indexOf('/') + 1)

/** Where a picture of it is taken: on the land about (x, z), `half` as much to each side (m), looking the way `turn` has it (degrees; 0: north); in a place's room, toward one of its walls, all of it or `near` (x, y, z from its corner, and as much to each side; m); a thing by itself; an icon, enlarged; or the paint as it is. */
export type View = { land: readonly [x: number, z: number, half: number, turn: number] } | { room: string; turn?: number; near?: readonly [x: number, y: number, z: number, half: number] } | { gear: string } | { icon: string } | { paint: true }
/** `files`: all that may be changed for it. `view`: how it is shown, before and after. `hasMark`: it is a mark made after the business's name, and does not follow another. */
type Made = { files: readonly string[]; view: View; hasMark?: true }

const ROOM = 'src/weat/rooms/'
const SIGNS: Readonly<Record<string, Made>> = {
  reeds: { files: ['src/weat/signs.ts'], view: { land: [-2199.3, -736.5, 8, -148] } },
  'costco-gas': { files: ['src/weat/signs.ts'], view: { land: [203, 663, 8, 90] } },
  costco: { files: ['src/weat/signs.ts'], view: { land: [157, 592, 11, 135] } },
  orlo: { files: ['src/weat/signs.ts'], view: { land: [541, 504, 8, 0] } },
  // (Its letter, on the wall within.)
  mcdonalds: { files: [`${ROOM}mcdonaldsModel.ts`], view: { room: 'mcdonalds', turn: 90, near: [0, 1.4, 10.5, 4] }, hasMark: true },
}
const ROOMS: Readonly<Record<string, string>> = {
  aid: 'siteModel.ts',
  'costco-gas': 'stationModel.ts',
  reeds: 'gunsModel.ts',
  police: 'policeModel.ts',
  mcdonalds: 'mcdonaldsModel.ts',
  fiorillos: 'siteModel.ts',
  cramers: 'siteModel.ts',
  bank: 'siteModel.ts',
}
const GUN_FILES = ['pistolModel.ts', 'rifleModel.ts', 'huntingGunModel.ts', 'oldGunModel.ts', 'gunShapes.ts', 'gunParts.ts', 'gunModel.ts'].map((f) => `src/weat/${f}`)
const GEAR_FILES = ['gearModel.ts', 'groceryModel.ts', 'dishModel.ts', 'swingModel.ts'].map((f) => `src/weat/${f}`)
const PAINT: Made = { files: ['carDesigns.ts', 'carFine.ts', 'carSkin.ts'].map((f) => `src/weat/${f}`), view: { paint: true } }

/** The icons, by the file they are drawn in: under which name they are shown together, and where the game has them. */
export const ICON_GROUPS = {
  menu: { name: '菜单', where: '屏幕右下角的菜单', files: ['src/weat/menuIcons.ts'] },
  status: { name: '状态栏', where: '屏幕底部的状态栏', files: ['src/weat/statusIcons.ts'] },
  coin: { name: '状态栏', where: '金币数量与价格', files: ['src/weat/coinIcon.ts'] },
  effect: { name: '状态效果', where: '状态效果列表与图鉴', files: ['src/weat/effectIcons.ts'] },
  weather: { name: '天气', where: '小地图旁的天气', files: ['src/weat/weatherIcons.ts'] },
  map: { name: '地图', where: '小地图与地图', files: ['src/weat/mapSigns.ts'] },
  compass: { name: '地图', where: '小地图的指南针', files: ['src/weat/compass.ts'] },
  turn: { name: '导航', where: '驾驶导航', files: ['src/weat/turnSigns.ts'] },
  pointer: { name: '鼠标指针', where: '鼠标指针', files: ['src/weat/pointers.ts'] },
  bulb: { name: '其他', where: '加载时的生存提示', files: ['src/weat/bulbIcon.ts'] },
  bullet: { name: '其他', where: '装填进度', files: ['src/weat/bulletIcon.ts'] },
  unknown: { name: '其他', where: '图鉴中尚未发现的条目', files: ['src/weat/unknownIcon.ts'] },
  ghost: { name: '其他', where: '倒下后的画面', files: ['src/weat/ghostIcon.ts'] },
  kill: { name: '击杀提示', where: '小地图下方的击杀提示', files: ['src/weat/killIcons.ts'] },
  interface: { name: '界面', where: '按钮与窗口', files: ['src/components/weatIcons.ts'] },
} as const satisfies Record<string, { name: string; where: string; files: readonly string[] }>
export type IconGroup = keyof typeof ICON_GROUPS
const groupOf = (icon: string) => ICON_GROUPS[icon.split('/')[0] as IconGroup]
/** (That there is one of this name is known where they are drawn alone.) */
export const isIcon = (asset: string) => /^icon\/[a-z]+\/[\w-]{1,60}$/.test(asset) && Object.hasOwn(ICON_GROUPS, asset.split('/')[1])

/** All but the icons (iconList.ts) and the sounds, whose list is their own (public/assets/sounds/sounds.json). */
export const assetsOf = (gear: readonly GearKind[]): readonly string[] => [
  ...Object.keys(SIGNS).map((p) => `sign/${p}`),
  ...Object.keys(ROOMS).map((p) => `room/${p}`),
  ...gear.map((k) => `gear/${k}`),
  'paint/cars',
]
/** `isGun`: a thing's model is one of a gun. Null: it is no asset, or a sound. */
export function madeOf(asset: string, isGun: (kind: string) => boolean): Made | null {
  const of = subjectOf(asset)
  if (asset === 'paint/cars') return PAINT
  switch (kindOf(asset)) {
    case 'sign':
      return Object.hasOwn(SIGNS, of) ? SIGNS[of] : null
    case 'room':
      return Object.hasOwn(ROOMS, of) ? { files: [ROOM + ROOMS[of]], view: { room: of } } : null
    case 'gear':
      return { files: isGun(of) ? GUN_FILES : GEAR_FILES, view: { gear: of } }
    case 'icon':
      return isIcon(asset) ? { files: groupOf(of).files, view: { icon: asset } } : null
    default:
      return null
  }
}
export const isSound = (asset: string) => /^sound\/[a-z]+\/[a-z0-9-]{1,60}$/.test(asset)

/** In words. */
export function assetTold(asset: string, place: (id: string) => string, gear: (kind: GearKind) => string): string {
  const of = subjectOf(asset)
  switch (kindOf(asset)) {
    case 'sign':
      return `${place(of)} ${SIGNS[of]?.hasMark ? '墙面标志' : '招牌'}`
    case 'room':
      return `${place(of)} 室内`
    case 'gear':
      return gear(of as GearKind)
    case 'paint':
      return '车身贴图'
    case 'icon':
      return `${groupOf(of).name}图标 ${of.slice(of.indexOf('/') + 1)}`
    default:
      return of
  }
}

// ── What a change leaves as it was, though it no longer fits ──

export const touchedByName = (place: string): string[] => (SIGNS[place]?.hasMark ? [`sign/${place}`] : [])

/** A step of a gun's being filled is heard so long after the one before (s). */
const STEP_S = 0.06
type Heard = { out: readonly string[]; in: readonly string[]; racks?: readonly string[] }
/**
 * By other numbers of the guns: a magazine holds more or fewer, and its model is as it was; a gun is filled sooner than
 * its sounds are heard. `secondsOf`: how long a sound is.
 */
export function touchedByGuns(was: GunEdits, now: GunEdits, first: Readonly<Record<GunKind, Readonly<GunNumbers>>>, heard: Readonly<Record<GunKind, Heard>>, secondsOf: (sound: string) => number): string[] {
  const all = new Set<string>()
  for (const k of new Set([...Object.keys(was), ...Object.keys(now)]) as Set<GunKind>) {
    const [before, after] = [was, now].map((e) => (f: GunFieldKey) => e[k]?.[f] ?? first[k][f])
    if (before('holds') !== after('holds')) all.add(`gear/${k}`)
    const sounds = [...heard[k].out, ...heard[k].in, ...(heard[k].racks ?? [])].map((s) => `guns/${s}`)
    const long = sounds.reduce((sum, s) => sum + secondsOf(s) + STEP_S, 0)
    if (after('reloadS') < before('reloadS') && after('reloadS') < long) for (const s of sounds) all.add(`sound/${s}`)
  }
  return [...all]
}

// ── The tasks ──

/** `astra`: a sound, for astra to make. */
export const TASK_STATES = { waiting: '等待', astra: '交由 astra', making: '制作中', ready: '待确认', approved: '替换中', replaced: '已替换', failed: '失败', cancelled: '已取消' } as const
export type TaskState = keyof typeof TASK_STATES
/** What an admin may do with one, from which states, and what it is then. */
export const TASK_ACTS = {
  approve: { name: '同意替换', from: ['ready'], to: 'approved' },
  return: { name: '退回修改', from: ['ready'], to: 'waiting' },
  again: { name: '重新制作', from: ['failed'], to: 'waiting' },
  settle: { name: '标为已替换', from: ['astra'], to: 'replaced' },
  cancel: { name: '取消任务', from: ['waiting', 'astra', 'making', 'ready', 'failed'], to: 'cancelled' },
} as const satisfies Record<string, { name: string; from: readonly TaskState[]; to: TaskState }>
export type TaskAct = keyof typeof TASK_ACTS
export const mayAct = (act: TaskAct, state: TaskState) => (TASK_ACTS[act].from as readonly TaskState[]).includes(state)
export const isOver = (state: TaskState) => state === 'replaced' || state === 'cancelled'

/** `wish`: what is asked for. `cause`: the change it came of. `notes`: why it was sent back, each time. `told`: what was done, or why it failed. `pictures`: there are some, before and after. */
export type AssetTask = { id: number; asset: string; wish: string; cause: string | null; state: TaskState; notes: string[]; told: string | null; rev: string | null; pictures: boolean; addedAt: number; changedAt: number }
/** `today`: so many were begun in the last 24 hours. `seenAt`: when the maker last asked for one. */
export type Making = { isOn: boolean; aDay: number; today: number; seenAt: number | null }
/** `tasks`: those that are not over. */
export type AssetsNow = { tasks: AssetTask[]; making: Making; canEdit: boolean }
export const OVER_PAGE = 10
/** Of a time: what was over then, how many were begun, and how many of the assets replaced. */
export type AssetsOver = Paged<AssetTask> & { runs: number; replaced: number }
export const WISH_MOST = 1000
export const A_DAY = [1, 2, 3, 5, 10] as const
export const SIDES = ['before', 'after'] as const
