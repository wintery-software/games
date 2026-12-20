import { ROOT, type Shell } from './shell'

// The Flash games playing themselves, for the films behind the Flash room's menu (scripts/film.mjs, on the
// film page: components/FilmStage.tsx). A game whose progress the page keeps (games.json `save`) takes up a
// level of its own for each take; any other is taken from its title into play as a player would (`start`:
// its buttons clicked and keys pressed, the same each time). Then it plays on from there.

/** A key of the keyboard (as KEYS in games.ts names it) held or let go. */
type Press = (code: string, isDown: boolean) => void
/** A click at a point of the stage (px, as the stage is drawn at its own size). */
type Click = (x: number, y: number) => Promise<void>

/**
 * A step from a game's loading into play: a wait (ms), a click at a point of its stage (px, as the stage is
 * drawn at its own size), or a key pressed and let go (`key`), or held a while (`hold`, ms).
 */
export type StartStep = { wait: number } | { click: [number, number] } | { key: string } | { hold: [string, number] }

export type Demo = {
  /** A game with a kept level: the level each take starts on. */
  levels?: number[]
  /** Any other: the steps into play. */
  start?: StartStep[]
  /** After the level is taken up or the steps are done, until it is in play (ms). */
  settleMs: number
  /** Plays on; the returned call stops it. */
  play: (shell: Shell, press: Press, random: () => number, click: Click) => () => void
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** Orbox B: each move the shortest way to the exit, read from the level's blocks as they are now. */
function playOrbox(shell: Shell, press: Press, random: () => number) {
  const WAYS: Record<string, [number, number]> = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }
  // Where a turner (ext 2) sends a slide, by the way it came and its tr; any other tr stops it.
  const TURNS: Record<string, Record<number, string>> = {
    ArrowUp: { 2: 'ArrowRight', 3: 'ArrowLeft' },
    ArrowDown: { 1: 'ArrowRight', 4: 'ArrowLeft' },
    ArrowLeft: { 1: 'ArrowUp', 2: 'ArrowDown' },
    ArrowRight: { 4: 'ArrowUp', 3: 'ArrowDown' },
  }
  /** Past this many cells from the middle the cube falls off. */
  const EDGE = 12
  type Block = { ext: number; tr: number; tlp: number }
  type Board = { blocks: Map<string, Block>; exit: string | null; at: [number, number] }
  const level = `${ROOT}.level`
  const num = (path: string) => Number(shell.shellGet(path)) || 0

  const read = (): Board => {
    const blocks = new Map<string, Block>()
    for (const line of shell.shellKeys(level).split('\n')) {
      const [name, type] = line.split('\t')
      const cell = /^bl(-?\d+)a(-?\d+)$/.exec(name)
      if (!cell || type !== 'movieclip') continue
      const p = `${level}.${name}`
      blocks.set(`${cell[1]},${cell[2]}`, { ext: num(`${p}.ext`), tr: num(`${p}.tr`), tlp: num(`${p}.tlp`) })
    }
    const exit = /^bl(-?\d+)a(-?\d+)$/.exec(String(shell.shellGet(`${level}.exit`) ?? ''))
    return { blocks, exit: exit && `${exit[1]},${exit[2]}`, at: [Math.round(num(`${level}.pra._x`) / 20), Math.round(num(`${level}.pra._y`) / 20)] }
  }

  // Where a slide ends: a cell, 'exit', or null (it falls, or is sent where it cannot be told).
  const slide = ({ blocks, exit }: Board, [x, y]: [number, number], way: string): [number, number] | 'exit' | null => {
    for (let n = 0; n < 80; n++) {
      if (n > 0 && blocks.get(`${x},${y}`)?.tlp === 1) return null
      const [dx, dy] = WAYS[way]
      const next = `${x + dx},${y + dy}`
      const block = blocks.get(next)
      if (block?.ext === 2) {
        if (!TURNS[way][block.tr]) return [x, y]
        way = TURNS[way][block.tr]
      } else if (block && block.ext > 0 && block.ext !== 3) return next === exit ? 'exit' : [x, y]
      x += dx
      y += dy
      if (Math.abs(x) > EDGE || Math.abs(y) > EDGE) return null
    }
    return null
  }

  // The first move of the fewest to the exit; or, with none found, any move that does not fall.
  const plan = (board: Board) => {
    const seen = new Set([board.at.join()])
    let front: [[number, number], string | null][] = [[board.at, null]]
    while (front.length) {
      const next: typeof front = []
      for (const [at, first] of front)
        for (const way of Object.keys(WAYS)) {
          const to = slide(board, at, way)
          if (to === 'exit') return first ?? way
          if (!to || seen.has(to.join())) continue
          seen.add(to.join())
          next.push([to, first ?? way])
        }
      front = next
    }
    const safe = Object.keys(WAYS).filter((way) => slide(board, board.at, way))
    return safe.length ? safe[Math.floor(random() * safe.length)] : 'ArrowUp'
  }

  let on = true
  void (async () => {
    while (on) {
      // At rest on a level in play: the cube's frames 2, 4 and 5 wait for a key.
      for (let still = 0, last = ''; still < 3 && on; ) {
        await wait(120)
        const now = [`${ROOT}._currentframe`, `${ROOT}.lv`, `${level}.pra._x`, `${level}.pra._y`].map((p) => shell.shellGet(p)).join()
        still = now === last && [2, 4, 5].includes(num(`${level}.pra._currentframe`)) ? still + 1 : 0
        last = now
      }
      await wait(250 + random() * 450)
      if (!on) break
      const way = plan(read())
      press(way, true)
      await wait(90)
      press(way, false)
    }
  })()
  return () => void (on = false)
}

/** Super Metal Armor: the tank driven about, up the map more often than not, firing; kept whole, so the game goes on. */
function playMetalArmor(shell: Shell, press: Press, random: () => number) {
  const ways = ['ArrowRight', 'ArrowDown', 'ArrowLeft']
  const tank = `${ROOT}.wholeMap.char`
  const whole = setInterval(() => shell.shellSet(`${tank}.nowBlood`, shell.shellGet(`${tank}.totalBlood`) ?? 100), 100)
  let on = true
  void (async () => {
    while (on) {
      const r = random()
      const way = r < 0.4 ? 'ArrowUp' : ways[Math.floor(((r - 0.4) / 0.6) * 3)]
      press(way, true)
      const until = performance.now() + 500 + random() * 1400
      while (on && performance.now() < until) {
        press('KeyZ', true)
        await wait(60)
        press('KeyZ', false)
        await wait(140 + random() * 200)
      }
      press(way, false)
    }
  })()
  return () => {
    on = false
    clearInterval(whole)
  }
}

/**
 * A fighter walking about and hitting out: a way of the stick (`ways`, as up, right, down, left keys) held a
 * while, toward the right more often than not (where the fight goes on), while `hits` (each key by its weight,
 * as `[key, weight]`) are struck, now and then.
 */
function brawler(ways: [string, string, string, string], hits: [string, number][]) {
  const total = hits.reduce((n, [, w]) => n + w, 0)
  return (_shell: Shell, press: Press, random: () => number) => {
    const [up, right, down, left] = ways
    let on = true
    void (async () => {
      while (on) {
        const r = random()
        const way = r < 0.45 ? right : r < 0.6 ? left : r < 0.8 ? up : down
        const isStill = random() < 0.25
        if (!isStill) press(way, true)
        const until = performance.now() + 300 + random() * 900
        while (on && performance.now() < until) {
          let pick = random() * total
          const [hit] = hits.find(([, w]) => (pick -= w) < 0) ?? hits[0]
          press(hit, true)
          await wait(80)
          press(hit, false)
          await wait(120 + random() * 260)
        }
        if (!isStill) press(way, false)
      }
    })()
    return () => void (on = false)
  }
}

/** A game that goes on by one key (`key`), pressed now and then. */
function tapper(key: string, everyMs: number) {
  return (_shell: Shell, press: Press, random: () => number) => {
    let on = true
    void (async () => {
      while (on) {
        await wait(everyMs * (0.6 + random() * 0.8))
        press(key, true)
        await wait(90)
        press(key, false)
      }
    })()
    return () => void (on = false)
  }
}

/** A game that plays itself, once it is set going. */
const itself = () => () => {}

/** A game that plays a part by itself when its button (one of `buttons`) is clicked: each in turn, every `everyMs`. */
function picker(buttons: [number, number][], everyMs: number) {
  return (_shell: Shell, _press: Press, random: () => number, click: Click) => {
    let on = true
    void (async () => {
      for (let i = Math.floor(random() * buttons.length); on; i = (i + 1) % buttons.length) {
        await click(...buttons[i])
        await wait(everyMs)
      }
    })()
    return () => void (on = false)
  }
}

const WASD: [string, string, string, string] = ['KeyW', 'KeyD', 'KeyS', 'KeyA']

/** Crazy Flasher 2 and 3: punches (B) most, a jump (N) and a shot (Space) now and then. */
const crazyFlasherFight = brawler(WASD, [['KeyB', 6], ['KeyN', 1], ['Space', 1]])

/** The games that play themselves, by their ids in games.json. */
export const DEMOS: Record<string, Demo> = {
  'orbox-b': { levels: [1, 6, 12], settleMs: 1500, play: playOrbox },
  'super-metal-armor': { levels: [1, 3, 5], settleMs: 4500, play: playMetalArmor },
  // The sponsor's PLAY, the title's Start Game, Normal, the story's skip, out of the door into the street.
  'crazy-flasher-2': {
    start: [{ wait: 6000 }, { click: [300, 268] }, { wait: 16000 }, { click: [547, 105] }, { wait: 4000 }, { click: [560, 145] }, { wait: 7000 }, { click: [567, 333] }, { wait: 7000 }, { hold: ['KeyW', 2500] }, { wait: 5000 }],
    settleMs: 1000,
    play: crazyFlasherFight,
  },
  // The sponsor's PLAY, Game Start, Normal, the kit's OK, the first death match.
  'crazy-flasher-3': {
    start: [{ wait: 6000 }, { click: [300, 268] }, { wait: 18000 }, { click: [75, 157] }, { wait: 15000 }, { click: [78, 190] }, { wait: 10000 }, { click: [470, 321] }, { wait: 6000 }, { click: [80, 190] }, { wait: 14000 }],
    settleMs: 1000,
    play: crazyFlasherFight,
  },
  // The sponsor's PLAY, Play, the help's Play, the kit's OK, the story's first mission, its talk read on; walked about, its talk read on as it comes.
  'crazy-flasher-4': {
    start: [{ wait: 6000 }, { click: [240, 328] }, { wait: 16000 }, { click: [112, 139] }, { wait: 4000 }, { click: [240, 435] }, { wait: 4000 }, { click: [240, 455] }, { wait: 6000 }, { click: [312, 455] }, { wait: 6000 }, { click: [62, 68] }, { wait: 10000 }, ...Array.from({ length: 8 }, () => [{ key: 'Space' }, { wait: 1500 }]).flat(), { wait: 3000 }],
    settleMs: 1000,
    play: brawler(WASD, [['KeyR', 1], ['Space', 1]]),
  },
  // The sponsor's notice, a new game (where one was kept), the story's first mission; its talk read on, then walked into the fight.
  'crazy-flasher-5': {
    start: [
      { wait: 8000 }, { click: [290, 228] }, { wait: 12000 }, { click: [412, 231] }, { wait: 2500 }, { click: [75, 330] }, { wait: 2500 }, { click: [210, 338] }, { wait: 3000 },
      { click: [105, 140] }, { wait: 6000 }, { key: 'Space' }, { wait: 1500 }, { key: 'Space' }, { wait: 1500 }, { key: 'Space' }, { wait: 1500 }, { key: 'Space' }, { wait: 1500 },
    ],
    settleMs: 1000,
    play: brawler(WASD, [['Space', 2], ['KeyR', 1]]),
  },
  // The page's button, then its watching mode (欣赏模式) and its first fight; its three goes at it, played by
  // themselves, one after another.
  'xiao-xiao-2': { start: [{ wait: 12000 }, { click: [210, 100] }, { wait: 8000 }, { click: [356, 229] }, { wait: 4000 }, { click: [12, 65] }, { wait: 3000 }], settleMs: 0, play: picker([[53, 65], [53, 101], [53, 137]], 10500) },
  // The film itself, its fight won by Space pressed fast.
  'xiao-xiao-6': { start: [{ wait: 30000 }, { click: [133, 133] }, { key: 'Enter' }, { wait: 3000 }], settleMs: 500, play: tapper('Space', 250) },
  // Its options' Play, which plays its own demo.
  'xiao-xiao-9': { start: [{ wait: 10000 }, { click: [250, 150] }, { wait: 1000 }, { key: 'Enter' }, { wait: 4000 }, { click: [446, 270] }, { wait: 4000 }], settleMs: 500, play: itself },
}
