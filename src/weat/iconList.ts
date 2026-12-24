// All of Weat's pictures in squares, for its admin page (components/WeatAdminLibrary.tsx) and for what draws one before and
// after it is made anew (scripts/weat-eye.ts): read from where each is drawn, so one drawn there is here by itself. A new
// file of them is listed here, and its group in assets.ts (test/weatIconList.test.ts).

import { t } from '@/i18n'
import { WEAT_ICONS } from '@/components/weatIcons'
import { SQUARE_PX } from '@/shared/squares'
import { ICON_GROUPS, type IconGroup, isIcon } from './assets'
import { BIKE_KINDS } from './bikes'
import { BULB } from './bulbIcon'
import { BULLET } from './bulletIcon'
import { COIN } from './coinIcon'
import { compassSquares } from './compass'
import { effectRows } from './effectIcons'
import { EFFECT_KINDS } from './effectKinds'
import { GHOST } from './ghostIcon'
import { CRITICAL_ART, KILL_ART, type KillIcon } from './killIcons'
import type { LandmarkKind } from './landmarks'
import { arrowSquares, HOME, PIN, PLATE_T, ROBOT, SIGNS, SKULL } from './mapSigns'
import { MENU_ART } from './menuIcons'
import { inkOf, LINE } from './pixels'
import { POINTER_KEYS, squaresOf } from './pointers'
import type { Turn } from './roads'
import { effectName, weatherName } from './say'
import { bikeRows, carRows, STATUS_ART } from './statusIcons'
import { TURN_SIGNS, TURN_SIGNS_SMALL } from './turnSigns'
import { UNKNOWN } from './unknownIcon'
import { WEATHER_KEYS } from './weather'
import { weatherRows } from './weatherIcons'

/** `inks`: the colour of each square, row by row, as CSS has it; null: none. `px`: how large a square is in the game. */
export type WeatIcon = { asset: string; name: string; w: number; h: number; inks: readonly (string | null)[]; px: number }

const drawn = (rows: readonly string[], px = SQUARE_PX, own: Readonly<Record<string, string>> = {}) => ({ w: rows[0].length, h: rows.length, px, inks: rows.flatMap((row) => [...row].map((c) => own[c] ?? inkOf(c))) })
/** Of the text's own colour, and a second one. */
const ONE_INK = { '#': 'currentColor', o: inkOf('S')! }

/** A path of a library's, on its grid of 24 by 24: a square is drawn if its middle is within. */
function ofPath(path: string) {
  const side = 24
  const edges: [x: number, y: number, x2: number, y2: number][] = []
  let [x, y, x0, y0, does] = [0, 0, 0, 0, '']
  const parts = path.match(/[a-z]|-?(?:\d+\.?\d*|\.\d+)/gi) ?? []
  for (let i = 0; i < parts.length; ) {
    if (/[a-z]/i.test(parts[i])) does = parts[i++]
    const what = does.toLowerCase()
    const [fromX, fromY] = does === what ? [x, y] : [0, 0]
    const [toX, toY] = what === 'z' ? [x0, y0] : what === 'h' ? [fromX + +parts[i++], y] : what === 'v' ? [x, fromY + +parts[i++]] : [fromX + +parts[i++], fromY + +parts[i++]]
    if (what === 'm') {
      ;[x0, y0] = [toX, toY]
      does = does === what ? 'l' : 'L'
    } else edges.push([x, y, toX, toY])
    ;[x, y] = [toX, toY]
  }
  const isIn = (px: number, py: number) => edges.reduce((n, [ax, ay, bx, by]) => (ay <= py !== by <= py && ax + ((py - ay) / (by - ay)) * (bx - ax) > px ? n + (by > ay ? 1 : -1) : n), 0) !== 0
  return { w: side, h: side, px: 1, inks: Array.from({ length: side * side }, (_, i) => (isIn((i % side) + 0.5, Math.floor(i / side) + 0.5) ? 'currentColor' : null)) }
}

/** A place's sign on its plate, as the maps have it (components/mapMarks.ts). */
function onPlate(kind: string, sign: readonly string[]) {
  const side = sign.length + 2 * PLATE_T
  const rows = Array.from({ length: side }, (_, y) =>
    Array.from({ length: side }, (_, x) => {
      const isEnd = [x, y].map((v) => v === 0 || v === side - 1)
      if (isEnd.some(Boolean)) return isEnd.every(Boolean) ? '.' : LINE
      const c = sign[y - PLATE_T]?.[x - PLATE_T] ?? '.'
      return c === '.' ? '_' : c
    }).join(''),
  )
  return drawn(rows, SQUARE_PX, { _: `var(--map-${kind}, ${inkOf('h')})` })
}

type Drawn = [key: string, name: string, picture: Omit<WeatIcon, 'asset' | 'name'>]
const named = (at: string, first: string) => (t.has(at) ? t(at as 'weat.pack.title') : first)
const MAP_NAMES: Partial<Record<LandmarkKind | 'exit', string>> = { flats: '公寓', fuel: '加油站', guns: '枪店', aid: '救护站', police: '警察局', station: '车站', underpass: '地下通道', food: '餐饮', garage: '车库', warehouse: '仓库', office: '办公楼', bank: '银行', clinic: '诊所', store: '商店', shut: '停业地点', exit: '出口' }
const KILL_NAMES: Record<KillIcon, string> = { self: '自杀', fists: '徒手', strike: '智械攻击', spray: '喷洒', blast: '爆炸', car: '车辆撞击', fall: '坠落' }
const POINTER_NAMES: Record<string, string> = { plain: '默认', use: '可使用', attack: '攻击', sight: '瞄准', open: '可拖动', shut: '拖动中', no: '不可用', text: '文字输入' }

/** `source`: the text of components/weatIcons.ts, where the interface's icons have their names: Hugeicons' own, which the icons themselves do not tell. */
const GROUPS: Record<IconGroup, (source: string) => Drawn[]> = {
  menu: () => Object.entries(MENU_ART).map(([k, rows]) => [k, named(k === 'settings' ? 'shared.settings.title' : `weat.${k}.title`, k), drawn(rows)]),
  status: () => [
    ...Object.entries(STATUS_ART).map(([k, rows]): Drawn => [k, named(k === 'fuel' || k === 'battery' ? `weat.hud.meters.${k}` : `weat.fact.${k}`, k), drawn(rows, 1)]),
    ['car', t('weat.hud.meters.car'), drawn(carRows(['whole']), 1)],
    ...BIKE_KINDS.map((k): Drawn => [k, t(`weat.bike.${k}`), drawn(bikeRows(k), 1)]),
  ],
  effect: () => EFFECT_KINDS.map((k) => (({ rows, ground }) => [k, effectName(k), drawn(rows, SQUARE_PX, { '.': ground })])(effectRows(k))),
  weather: () => [false, true].flatMap((isNight) => WEATHER_KEYS.map((k): Drawn => [`${k}-${isNight ? 'night' : 'day'}`, `${weatherName(k)}（${isNight ? '夜间' : '日间'}）`, drawn(weatherRows(k, isNight))])),
  map: () => [
    ['home', '住所', drawn(HOME)],
    ['pin', '标记地点', drawn(PIN)],
    ['skull', '倒下地点', drawn(SKULL)],
    ['robot', '智械', drawn(ROBOT)],
    ['player', '玩家', drawn(arrowSquares(0))],
    ...Object.entries(SIGNS).filter(([k]) => k !== 'home').map(([k, rows]): Drawn => [`sign-${k}`, MAP_NAMES[k as LandmarkKind] ?? k, onPlate(k, rows)]),
  ],
  compass: () => [['compass', '指南针', drawn(compassSquares(0))]],
  turn: () => [['', TURN_SIGNS, ''] as const, ['small-', TURN_SIGNS_SMALL, '（小）'] as const].flatMap(([before, signs, after]) => Object.entries(signs).map(([k, rows]): Drawn => [before + k, t(`weat.way.turn.${k as Turn}`) + after, drawn(rows, SQUARE_PX, ONE_INK)])),
  pointer: () => POINTER_KEYS.map((k) => [k, POINTER_NAMES[k] ?? k, ((inks) => ({ w: Math.sqrt(inks.length), h: Math.sqrt(inks.length), px: SQUARE_PX, inks }))(squaresOf(k))]),
  coin: () => [['coin', '金币', drawn(COIN, 1)]],
  bulb: () => [['bulb', '提示', drawn(BULB, 1)]],
  bullet: () => [['bullet', '子弹', drawn(BULLET, 1)]],
  unknown: () => [['unknown', '未知', drawn(UNKNOWN)]],
  ghost: () => [['ghost', '幽灵', drawn(GHOST)]],
  kill: () => [...Object.entries(KILL_ART).map(([k, rows]): Drawn => [k, KILL_NAMES[k as KillIcon], drawn(rows, 1, ONE_INK)]), ['critical', '暴击', drawn(CRITICAL_ART, 1, ONE_INK)]],
  interface: (source) => {
    const names = [...source.matchAll(/^ {2}(?:\[| {2})(\w+Icon),/gm)].map((m) => m[1])
    return [...WEAT_ICONS.values()].map((is, i) => [names[i], names[i], typeof is === 'string' ? ofPath(is) : drawn(is, SQUARE_PX, ONE_INK)])
  },
}
export const iconsOf = (group: IconGroup, source: string): WeatIcon[] => GROUPS[group](source).map(([key, name, picture]) => ({ asset: `icon/${group}/${key}`, name, ...picture }))
/** Null: it is none. */
export const iconOf = (asset: string, source: string) => (isIcon(asset) && iconsOf(asset.split('/')[1] as IconGroup, source).find((i) => i.asset === asset)) || null
export const ICON_GROUP_KEYS = Object.keys(ICON_GROUPS) as IconGroup[]
