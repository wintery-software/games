// What an admin may set is never written in the code: a thing's own numbers are in things.json, a rule's in numbers.json,
// a gun's in guns.json, what costs and pays in economy.json (src/weat/numbers.ts, economy.ts), and only what is edited in
// the database. Here a number that is not fails, unless it is told why it may stand in the code.
//
// Failing? Put the number in the JSON it belongs to, and read it by `numbers`, `numbersAt` or `presetFor`; it is then on
// the admin page once it has its entry in src/weat/functions. Only what no admin would ever set goes in a list here.

import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

import { EFFECTS } from '@/weat/effectKinds'
import '@/weat/functions'
import { GEAR, GEAR_KINDS, gearOf } from '@/weat/gear'
import { GUN_FIELDS } from '@/weat/gunEdits'
import { BOXES } from '@/weat/loot'
import { isNumbered } from '@/weat/numbers'
import { RECIPES } from '@/weat/recipes'
import { ROBOTS } from '@/weat/robots'
import { partOf, WEAPON_AFFIX_IDS } from '@/weat/weaponAffixes'
import { ZONES } from '@/weat/zones'

/** Every number in a table that none may set, by where it is. `isLeft`: those that may stand in the code. */
function unset(name: string, holder: object, isLeft: (path: string) => boolean): string[] {
  return Object.entries(holder).flatMap(([key, v]) => {
    const path = `${name}.${key}`
    if (isLeft(path)) return []
    if (typeof v === 'number') return isNumbered(holder, Array.isArray(holder) ? Number(key) : key) ? [] : [path]
    return v && typeof v === 'object' ? unset(path, v, isLeft) : []
  })
}

it('has every number of a thing where an admin may set it', () => {
  const isGun = (kind: string) => gearOf(kind as (typeof GEAR_KINDS)[number])?.is === 'gun'
  const all = [
    ...unset('gear', Object.fromEntries(GEAR_KINDS.filter((k) => !isGun(k)).map((k) => [k, GEAR[k]])), (path) =>
      // The real thing's length and how it is held, which its drawing goes by too; what never wears out; and an effect that has no time of its own.
      /\.(reach|hands)$/.test(path) || (path.endsWith('.hits') && !isFinite((GEAR as Record<string, { hits?: number }>)[path.split('.')[1]].hits!)) || path.endsWith('.gives.poison')),
    // How tall it is drawn; and what an effect without a time of its own is given for.
    ...unset('robots', ROBOTS, (path) => /\.h$/.test(path) || /\.gives\.\d+\.s$/.test(path)),
    // Where it is on the map.
    ...unset('zones', ZONES, (path) => /\.(at|line)$/.test(path)),
    ...unset('parts', Object.fromEntries(WEAPON_AFFIX_IDS.map((id) => [id, partOf(id).effects])), () => false),
    ...unset('recipes', RECIPES, () => false),
    // (How often a gun is in it is set with all else of the gun's.)
    ...unset('boxes', BOXES, (path) => path.includes('.shares.') && isGun(path.split('.').at(-1)!)),
    // How often the wire's harm is told, and shown: as fine as it can be seen.
    ...unset('effects', EFFECTS, (path) => path === 'effects.wire.everyS'),
  ]
  expect(all).toEqual([])
})

it('has every number of a gun among those an admin may set', () => {
  for (const kind of GEAR_KINDS) {
    const gear = gearOf(kind)
    if (gear.is === 'gun') expect(Object.entries(gear).flatMap(([key, v]) => (typeof v === 'number' && !(key in GUN_FIELDS) ? [`${kind}.${key}`] : []))).toEqual([])
  }
})

/** Why a number may stand in the code of the modules that hold the game's rules; whose they are, by module. */
const LEFT: Record<string, Record<string, string>> = {
  'a unit, a colour, an order or another fact, not a choice': {
    gear: 'DAY_MS NO_SLOT', guns: 'RAD', zones: 'DAY_MS MIDNIGHT_MS', affixes: 'MINUTE_S EVEN_QUALITY', luck: 'HOUR_MS NEW_MOON_MS MONTH_MS MIDNIGHT_MS', quality: 'QUALITIES', alliance: 'NO_POINTS', staff: 'FACING', recoil: 'TURNS LEFT', groceries: 'RAW',
  },
  'made of the numbers in the JSON, or their bounds': {
    gear: 'GEAR FISTS', robots: 'FILTH NERVE_DAMAGE TRAUMA GASH ROBOTS', loot: 'PIECES', affixes: 'FOOD_AFFIXES SHARE LASTS', weaponAffixes: 'STATS PARTS', quality: 'DAMAGE LASTS NOURISHES PRICE_TIMES SHARES', effectKinds: 'EFFECTS', medical: 'HOURS', forge: 'PARTS_MORE BENCH_MOST', economyFields: 'PRICE SWITCH FIELDS', zones: 'ZONES ZONE_IDS',
  },
  'where things are on the map': { errands: 'SPOTS', zones: 'DE_LA_CRUZ_NORTH DE_LA_CRUZ DE_LA_CRUZ_SOUTH MARTIN AVIATION COLEMAN COLEMAN_EAST COLEMAN_END BROKAW CENTRAL BAYSHORE SANTA_CLARA FOURTH RAILWAY_Z LANDS', allianceGuards: 'POSTS' },
  'what the screens, the pictures and what is kept are made for: another number needs another drawing': {
    gear: 'PACK_SLOTS HAND_SLOTS', home: 'STORES', affixes: 'WEAPON_MOST FOOD_MOST', weaponAffixes: 'SCOPE_STEPS SCOPE_SIZES', stamina: 'STAMINA_MAX NUMBERS', attributes: 'POINTS_MAX', alliance: 'GOALS', day: 'HEALTH_MAX', robots: 'ROBOT_LEVEL_MAX', lying: 'LIES_BLINK_MS BLINK_HZ SEEN', recoil: 'ASIDE',
  },
  'bodies, arms, guns and cars as they are drawn': { robots: 'SENTRY_MUZZLE', carHarm: 'TYRES CRACKED_AT SEAT HEAD_Y WHEEL_Y DRIVER_R SEAT_Y TYRE_R TYRE_H PANE_IN WHEEL_MEANT_R DRIVER_MEANT EYE_MEANT', gear: 'ARM STEP', lying: 'PICK_R', day: 'OPEN_REACH RULE_R PACE_MAX', weaponAffixes: 'LARGE_THROUGH', zones: 'HARD_GAP' },
  'a limit on what may be asked of the server, or on how much of it one may take': { guns: 'RANGE_CAP', shops: 'STOCK_MOST BUY_MAX', alliance: 'MODEL_MOST PLAYERS_PAGE', luck: 'PERCENT_MOST READ_MOST', luckPolicy: 'RULES_MOST RULE_NAME_MOST TIME MOMENT MONTH_DAY COMMON RULE', horde: 'ROBOTS_MAX', weaponAffixes: 'LEAST' },
  'how the luck of the day is reckoned: what is set of it is on its own page': { luck: 'LUCK_EVERY_MS RANDOM_HOURS RANDOM_SEED' },
  'only where players may build, which is off': { day: 'BOMB_BLAST_R THROW_REACH THROW_LIFT' },
  'how robots, guards and driverless taxis go, stand, climb and look about': {
    driverless: 'TAXI_APART LOST_S HOME_V TURN_AT TURN_V BEHIND BEHIND_R BACK_S STUCK_S FREE_V LOOK_EVERY_S ASIDE KERB EYE_H BODY_H WHIMS ASTRAY',
    horde: 'COME_R GO_R ROUND_R COME_EVERY_S EYE_NEW_R EYE_AT_ONCE_R EYE_COME_R EYE_EVERY_S SEE_COS LOOK_EVERY_S LATE_REACH SPRAY_V NOZZLE_Y SPRAY_R CLIMB CRAWL_CLIMB DROP CLIMB_S FALL_V ASIDE_FAR PUSH_FADE SLIDE_FADE DOWN_TIMES BLAST_V BLEED_EVERY_S APART UNSEEN_R UNSEEN_V FIELD_R FIELD_W FIELD_EVERY_S SIDES NEAR_R AGAINST GUARD_SEE_R GUARD_TURN OFF_POST CHEST_Y',
    staff: 'ROUNDS_MOST GUN_LEFT ROUNDS_LEFT SHIFT_MS REPLACED_MS LIE_S GRACE_S GRACE_IN_S STRUCK_S FIRED_S CALM_S GRUDGE_MS ERROR_RAD LATE_S AIMS_S REST_S LOOK_S NEAR_R STROLL_K RUSH_K THINK_S APART TURN_K AT_COUNTER',
    allianceGuards: 'COME_R GO_R UNDER_TOWERS_Y NEAR_FENCE_R LOOK_EVERY_S ERROR_RAD AIMS_S LOOKS_S RESTS_S LOOKS_ASIDE_RAD NEAR_R STROLL_K THERE_R STUCK_S TURN_K SHELTER_LOST_S',
  },
}
const RULES = ['gear', 'groceries', 'dishes', 'clothes', 'guns', 'recipes', 'shops', 'errands', 'work', 'zones', 'robots', 'loot', 'affixes', 'weaponAffixes', 'quality', 'harm', 'stats', 'stamina', 'attributes', 'alliance', 'economy', 'economyFields', 'priceRates', 'market', 'effectKinds', 'carHarm', 'driverless', 'medical', 'day', 'lying', 'forge', 'luck', 'luckPolicy', 'home', 'horde', 'staff', 'allianceGuards', 'recoil']
/** The constants of a module with a number written in them. */
function writtenIn(module: string) {
  const code = readFileSync(new URL(`../src/weat/${module}.ts`, import.meta.url), 'utf8')
  return [...code.matchAll(/^(?:export )?const ([A-Z][A-Z0-9_]+)\b(?::[^=\n]*)? = (.*(?:\n[ \t})\]].*)*)/gm)].flatMap(([, name, value]) => {
    const bare = value.replace(/'[^'\n]*'|`[^`]*`|\/\*[^]*?\*\/|\/\/.*/g, '')
    return !/^numbers\(/.test(bare) && /(?<![\w.])\d/.test(bare) ? [name] : []
  })
}
it.each(RULES)('has no number written into the rules of %s, but those that are told of', (module) => {
  const left = Object.values(LEFT).flatMap((by) => (by[module] ?? '').split(' ').filter(Boolean))
  expect(writtenIn(module).toSorted()).toEqual(left.toSorted())
})
