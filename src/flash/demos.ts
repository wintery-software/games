import { ROOT, type Shell } from './shell'

// The Flash games playing themselves, for the films behind the Flash room's menu (scripts/film.mjs, on the
// film page: components/FilmStage.tsx). Each takes up a level of its own for each take, and plays on from there.

/** A key of the keyboard (as KEYS in games.ts names it) held or let go. */
type Press = (code: string, isDown: boolean) => void

export type Demo = {
  /** The game's title frame: the game is in and waits there. */
  title: number
  /** The level each take starts on. */
  levels: number[]
  /** After the level is taken up, until it is in play (ms). */
  settleMs: number
  /** Plays on; the returned call stops it. */
  play: (shell: Shell, press: Press, random: () => number) => () => void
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

/** The games that play themselves, by their ids in games.json. */
export const DEMOS: Record<string, Demo> = {
  'orbox-b': { title: 9, levels: [1, 6, 12], settleMs: 1500, play: playOrbox },
  'super-metal-armor': { title: 327, levels: [1, 3, 5], settleMs: 4500, play: playMetalArmor },
}
