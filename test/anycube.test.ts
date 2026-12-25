// anycube's rules (src/puzzles/anycube/game.ts) and its levels: every level can be passed, in the fewest
// moves it says.

import { describe, expect, test } from 'vitest'

import { type Action, type State, CLOCKWISE, COUNTERCLOCKWISE, START_STATE, VIEWS, VOID_DEPTH, act, heightOf, lavaLevel, measure, move, readLevel, solve, turned } from '@/puzzles/anycube/game'
import { ANYCUBE, COURSES, MIRAGE } from '@/puzzles/anycube/courses'
import { LESSONS, lessonsFor, lessonsOf } from '@/puzzles/anycube/lessons'
import { fuzz, play } from '@/puzzles/anycube/script'

const LEVELS = ANYCUBE.levels
/** Every level of both sets, each with its name in them. */
const ALL = COURSES.flatMap((c) => c.levels.map((level, i) => ({ level, name: `${c.name} ${i + 1}` })))
/** How many levels go from the fewest moves to the most, and from which level (from 0) on, in each set. */
const FIVE = 5
const SORTED_FROM: Record<string, number> = { anycube: 15, mirage: 2 }

describe('a move', () => {
  test('slides on to the column before a higher one', () => {
    const b = readLevel({ rows: ['0001'], start: [0, 0], exit: [3, 0] })
    const m = move(b, b.start, 0)
    expect(m.outcome).toBe('stopped')
    expect(m.end).toBe(2)
  })

  test('against a higher column at once goes nowhere', () => {
    const b = readLevel({ rows: ['01'], start: [0, 0], exit: [1, 0] })
    expect(move(b, b.start, 0).outcome).toBe('blocked')
  })

  test('goes over a drop and stops where it lands', () => {
    const b = readLevel({ rows: ['2100'], start: [0, 0], exit: [3, 0] })
    const m = move(b, b.start, 0)
    expect(m.outcome).toBe('stopped')
    expect(m.end).toBe(1)
    expect(m.steps.map((s) => s.kind)).toEqual(['slide', 'drop'])
  })

  test('off the board or into a gap falls into the void', () => {
    const b = readLevel({ rows: ['00.0'], start: [0, 0], exit: [3, 0] })
    expect(move(b, b.start, 0).outcome).toBe('fell')
    expect(move(b, b.start, 2).outcome).toBe('fell')
  })

  test('wins over the exit, slid over or dropped onto', () => {
    const slid = readLevel({ rows: ['0000'], start: [0, 0], exit: [2, 0] })
    expect(move(slid, slid.start, 0)).toMatchObject({ outcome: 'won', end: 2 })
    const dropped = readLevel({ rows: ['10'], start: [0, 0], exit: [1, 0] })
    expect(move(dropped, dropped.start, 0)).toMatchObject({ outcome: 'won', end: 1 })
  })
})

describe('the tiles', () => {
  test('an arrow turns the cube its way', () => {
    const b = readLevel({ rows: ['000', '.00', '.00'], tiles: ['.v.', '...', '...'], start: [0, 0], exit: [2, 2] })
    const m = move(b, b.start, 0)
    expect(m.outcome).toBe('fell')
    const b2 = readLevel({ rows: ['000', '.01', '.00'], tiles: ['.v.', '...', '...'], start: [0, 0], exit: [1, 2] })
    expect(move(b2, b2.start, 0).outcome).toBe('won')
  })

  test('a brake stops it on it', () => {
    const b = readLevel({ rows: ['0000'], tiles: ['.o..'], start: [0, 0], exit: [3, 0] })
    expect(move(b, b.start, 0)).toMatchObject({ outcome: 'stopped', end: 1 })
  })

  test('a spring throws it up a step, onto the next column, where it stops', () => {
    const b = readLevel({ rows: ['00111'], tiles: ['.j...'], start: [0, 0], exit: [4, 0] })
    expect(move(b, b.start, 0)).toMatchObject({ outcome: 'stopped', end: 2 })
    const flat = readLevel({ rows: ['0000'], tiles: ['.j..'], start: [0, 0], exit: [3, 0] })
    expect(move(flat, flat.start, 0)).toMatchObject({ outcome: 'stopped', end: 2 })
    const tooHigh = readLevel({ rows: ['0022'], tiles: ['.j..'], start: [0, 0], exit: [3, 0] })
    expect(move(tooHigh, tooHigh.start, 0)).toMatchObject({ outcome: 'stopped', end: 1 })
  })

  test('a portal sends it to its other, and on the same way', () => {
    const b = readLevel({ rows: ['000.', '....', '0001'], tiles: ['.a..', '....', 'a...'], start: [0, 0], exit: [2, 2] })
    expect(move(b, b.start, 0).outcome).toBe('won')
  })

  test('a switch flips the gates', () => {
    const b = readLevel({ rows: ['00000'], tiles: ['.s.G.'], start: [0, 0], exit: [4, 0] })
    expect(heightOf(b, 3, START_STATE)).toBe(1)
    const m = move(b, b.start, 0)
    expect(m.outcome).toBe('won')
    expect(m.state.flipped).toBe(true)
  })

  test('a cracked column falls away once the cube is off it', () => {
    const b = readLevel({ rows: ['0001'], tiles: ['.c..'], start: [0, 0], exit: [3, 0] })
    const there = move(b, b.start, 0)
    expect(there).toMatchObject({ outcome: 'stopped', end: 2 })
    expect(there.state.fallen.has(1)).toBe(true)
    expect(move(b, there.end, 2, there.state).outcome).toBe('fell')
  })

  test('a brittle column sent against is smashed down to the cube, the cube where it is', () => {
    const b = readLevel({ rows: ['0021'], tiles: ['..x.'], start: [0, 0], exit: [3, 0] })
    const there = move(b, b.start, 0)
    expect(there).toMatchObject({ outcome: 'stopped', end: 1 })
    expect(there.steps.map((s) => s.kind)).toEqual(['slide', 'smash'])
    expect(heightOf(b, 2, there.state)).toBe(0)
    expect(move(b, there.end, 0, there.state)).toMatchObject({ outcome: 'stopped', end: 2 })
  })
})

describe('the hazards', () => {
  test('a column under the lava is none to stand on', () => {
    const b = readLevel({ rows: ['1101'], start: [0, 0], exit: [3, 0], lava: [1, 0] })
    expect(move(b, b.start, 0).outcome).toBe('fell')
  })

  test('the lava rises a step every so many moves, taking the head on a column it covers', () => {
    const b = readLevel({ rows: ['1112', '1...', '2...'], start: [0, 0], exit: [3, 0], lava: [1, 1] })
    expect(lavaLevel(b, START_STATE)).toBe(1)
    // One move down to the foot of the high column: the lava up to height 2 after it, over the column the head is on.
    const m = move(b, b.start, 1)
    expect(m.steps.map((s) => s.kind)).toContain('rise')
    expect(m.outcome).toBe('fell')
  })

  test('an earthquake every so many moves raises the quake columns down and lowers those up', () => {
    const b = readLevel({ rows: ['00001', '00000'], tiles: ['..q..', '.....'], start: [0, 0], exit: [4, 1], quake: 1 })
    // Over the quake column while it is down, to the wall: one move, and the earthquake after it.
    const there = move(b, b.start, 0)
    expect(there).toMatchObject({ outcome: 'stopped', end: 3 })
    expect(there.steps.map((s) => s.kind)).toContain('quake')
    expect(heightOf(b, 2, there.state)).toBe(1)
    // Now it stands in the way.
    expect(move(b, there.end, 2, there.state).outcome).toBe('blocked')
  })
})

describe('the view', () => {
  // Seen from the corner the first view is from, a top one step down and one further in on both ways lies where
  // the nearer one's would: off the edge at (2, 0) height 1, the column at (3, 1) height 0 looks next to it.
  const level = { rows: ['11...', '...01', '...0.'], start: [0, 0] as [number, number], exit: [3, 2] as [number, number], seen: true }

  test('a way it makes is taken: off the edge onto what looks next to it', () => {
    const b = readLevel(level)
    const m = move(b, b.start, 0)
    expect(m).toMatchObject({ outcome: 'stopped', end: 3 + 1 * 5 })
    expect(m.touched.has('seen')).toBe(true)
  })

  test('a top half hidden by a column beside the way is no way', () => {
    const b = readLevel({ ...level, rows: ['11...', '..101', '...0.'] })
    expect(move(b, b.start, 0).outcome).toBe('fell')
  })

  test('a top behind a column is no way', () => {
    // (The column at (2, 1), two high, stands in front of the edge the cube goes over.)
    const b = readLevel({ ...level, rows: ['11...', '..201', '...0.'] })
    expect(move(b, b.start, 0).touched.has('seen')).toBe(false)
  })

  test('a top that hides the real next one, and looks to be it, is the one gone onto', () => {
    // From (1, 2) north: the floor at (1, 1) is as high as the cube, but the top at (0, 0), a step up and nearer the
    // eye, stands right over it in the picture. (The start of world line 16 was such a place.)
    const hides = { rows: ['10.', '00.', '00.'], start: [1, 2] as [number, number], exit: [0, 2] as [number, number], seen: true }
    const b = readLevel(hides)
    const m = move(b, b.start, 3)
    expect(m.steps[0]).toMatchObject({ kind: 'slide', x: 0, z: 0, y: 1 })
    expect(m.touched.has('seen')).toBe(true)
    // From another corner the floor is in sight, and it goes on over it.
    expect(move(b, b.start, 3, turned(START_STATE, 1)).steps[0]).toMatchObject({ kind: 'slide', x: 1, z: 1, y: 0 })
    // And on a level without these ways it always does.
    const plain = readLevel({ ...hides, seen: false })
    expect(move(plain, plain.start, 3).steps[0]).toMatchObject({ kind: 'slide', x: 1, z: 1, y: 0 })
  })

  test('turned away, the way is gone', () => {
    const b = readLevel(level)
    expect(move(b, b.start, 0, turned(START_STATE, 1)).outcome).toBe('fell')
  })
})

describe('a turn of the view', () => {
  // Where the camera stands round the board, seen from above with x to the right and z down.
  const eye = (view: number) => [-VIEWS[view][0], -VIEWS[view][2]]
  test.each([
    ['right', COUNTERCLOCKWISE],
    ['left', CLOCKWISE],
  ] as const)('%s goes the way it is named', (a, by) => {
    const s = act(readLevel({ rows: ['00'], start: [0, 0], exit: [1, 0] }), 0, a, START_STATE).state
    expect(s.view).toBe(turned(START_STATE, by).view)
    // The camera goes round the other way from the board (clockwise from above, x to z: a cross product over 0).
    const [x0, z0] = eye(START_STATE.view)
    const [x1, z1] = eye(s.view)
    expect(Math.sign(x0 * z1 - z0 * x1)).toBe(by === COUNTERCLOCKWISE ? 1 : -1)
  })
})

describe('a ring', () => {
  test('a move round a ring of arrows ends once round, and no solution takes it', () => {
    // Two arrows facing each other: sent onto them, the cube would go back and forth for ever.
    const b = readLevel({ rows: ['00000'], tiles: ['.>.<.'], start: [0, 0], exit: [4, 0] })
    const m = move(b, b.start, 0)
    expect(m.isLooped).toBe(true)
    expect(m.steps.length).toBeLessThan(20)
  })

  test('no level asks for a move that goes round for ever', () => {
    for (const { level, name: i } of ALL) {
      const b = readLevel(level)
      let at = b.start
      let state = START_STATE
      for (const d of solve(b)!) {
        const m = act(b, at, d, state)
        expect(m.isLooped, i).toBeFalsy()
        expect(m.steps.length, i).toBeLessThan(40)
        at = m.end
        state = m.state
      }
    }
  })
})

describe('the levels', () => {
  test("anycube has a hundred, Anycube Mirage the view's ways", () => {
    expect(LEVELS.length).toBe(100)
    expect(ANYCUBE.chapters.reduce((n, c) => n + c.count, 0)).toBe(100)
    expect(MIRAGE.chapters.reduce((n, c) => n + c.count, 0)).toBe(MIRAGE.levels.length)
    expect(LEVELS.filter((l) => l.seen)).toEqual([])
    expect(MIRAGE.levels.every((l) => l.seen)).toBe(true)
  })

  test('each can be passed, in the fewest moves it says', () => {
    for (const { level, name } of ALL) {
      const way = solve(readLevel(level))
      expect(way, name).not.toBeNull()
      expect(way!.length, name).toBe(level.fewest)
    }
  })

  test('the moves found pass it', () => {
    for (const { level } of ALL) {
      const b = readLevel(level)
      let at = b.start
      let state = START_STATE
      const way = solve(b)!
      way.forEach((d, n) => {
        const m = act(b, at, d, state)
        expect(m.outcome).toBe(n === way.length - 1 ? 'won' : 'stopped')
        at = m.end
        state = m.state
      })
    }
  })

  test('each five after those that bring things in gets no easier, and the last level is the hardest of all', () => {
    for (const c of COURSES) {
      const fewest = c.levels.map((l) => measure(readLevel(l)).fewest)
      const from = SORTED_FROM[c.id]
      for (let i = from + 1; i < fewest.length; i++) if ((i - from) % FIVE) expect(fewest[i], `${c.name} ${i + 1}`).toBeGreaterThanOrEqual(fewest[i - 1])
      expect(Math.max(...fewest), c.name).toBe(fewest[fewest.length - 1])
    }
  })

  test('from one level to the next, the fewest moves never go up by more than two', () => {
    for (const c of COURSES) c.levels.forEach((l, i) => i && expect(l.fewest! - c.levels[i - 1].fewest!, `${c.name} ${i + 1}`).toBeLessThanOrEqual(2))
  })

  test('no move on the fewest only waits: none comes back to where the cube has been, nothing changed', () => {
    ALL.forEach(({ level, name: i }) => {
      const b = readLevel(level)
      const place = (at: number, s: typeof START_STATE) => `${at}|${s.flipped}|${[...s.fallen]}|${[...s.broken]}`
      const been = new Set([place(b.start, START_STATE)])
      let at = b.start
      let state = START_STATE
      for (const a of solve(b)!) {
        const m = act(b, at, a, state)
        at = m.end
        state = m.state
        if (typeof a !== 'number') continue
        expect(been.has(place(at, state)), i).toBe(false)
        been.add(place(at, state))
      }
    })
  })

  test("anycube's thirteenth level and its last world are against the clock, and Anycube Mirage's last five", () => {
    LEVELS.forEach((l, i) => expect(!!l.seconds, `level ${i + 1}`).toBe(i === 12 || i >= 80))
    MIRAGE.levels.forEach((l, i) => expect(!!l.seconds, `Mirage ${i + 1}`).toBe(i >= MIRAGE.levels.length - 5))
  })

  test("everything but the view's ways is brought in by anycube's thirteenth level; Anycube Mirage's first brings those in", () => {
    const first = { ...ANYCUBE, levels: LEVELS.slice(0, 13) }
    const shown = new Set(first.levels.flatMap((_, i) => lessonsFor(first, i).map((l) => l.key)))
    expect([...shown].sort()).toEqual(LESSONS.map((l) => l.key).filter((k) => k !== 'seen').sort())
    expect(lessonsOf(MIRAGE, 0).map((l) => l.key)).toContain('seen')
  })
})

describe('the lessons', () => {
  test('each is brought in by one level, the first that has it', () => {
    const seen = new Map<string, number>()
    LEVELS.forEach((_, i) => {
      for (const l of lessonsOf(ANYCUBE, i)) {
        expect(seen.has(l.key), l.key).toBe(false)
        seen.set(l.key, i + 1)
      }
    })
    expect(seen.get('move')).toBe(1)
    expect(seen.get('drop')).toBe(2)
    expect(seen.get('turn')).toBe(3)
    expect(seen.size).toBe(LESSONS.length - 1)
  })

  test('a level opened with nothing taught yet first teaches the basics and all that is on it', () => {
    const keys = (i: number) => lessonsFor(ANYCUBE, i).map((l) => l.key)
    expect(keys(0)).toEqual(['move'])
    expect(keys(1)).toEqual(['move', 'drop'])
    LEVELS.forEach((level, i) => {
      if (i < ANYCUBE.turnFrom) return
      for (const k of ['move', 'drop', 'turn']) expect(keys(i), `${i + 1}`).toContain(k)
      if (level.lava) expect(keys(i), `${i + 1}`).toContain('lava')
    })
    // (Anycube Mirage's basics are known from anycube: not taught again; only its own things are.)
    MIRAGE.levels.forEach((_, i) => {
      const keys = lessonsFor(MIRAGE, i).map((l) => l.key)
      expect(keys, `Mirage ${i + 1}`).toContain('seen')
      for (const k of ['move', 'drop', 'turn']) expect(keys, `Mirage ${i + 1}`).not.toContain(k)
    })
  })

  test("each one's picture plays through, showing what it teaches", () => {
    const shows: Record<string, string> = { drop: 'drop', arrow: 'turn', cracked: 'crack', spring: 'hop', brake: 'brake', lava: 'rise', switch: 'switch', quake: 'quake', portal: 'portal', seen: 'seen', brittle: 'smash' }
    for (const l of LESSONS) {
      const b = readLevel(l.demo.level)
      let at = b.start
      let state = START_STATE
      const kinds: string[] = []
      for (const a of l.demo.way) {
        const m = act(b, at, a, state)
        expect(m.outcome, l.key).not.toBe('blocked')
        // (Each shows its one thing and plays again: none goes into the wormhole.)
        expect(m.outcome, l.key).not.toBe('won')
        kinds.push(...m.steps.map((s) => s.kind))
        at = m.end
        state = m.state
      }
      if (shows[l.key]) expect(kinds, l.key).toContain(shows[l.key])
    }
  })

  test("the brittle one's picture shows the column smashed, the cube stopped before it, and the same way again onto it", () => {
    const { level, way } = LESSONS.find((l) => l.key === 'brittle')!.demo
    const b = readLevel(level)
    expect(way[1]).toBe(way[0])
    const smash = act(b, b.start, way[0], START_STATE)
    expect(smash).toMatchObject({ outcome: 'stopped', end: b.start })
    expect(smash.steps.map((s) => s.kind)).toEqual(['smash'])
    const over = act(b, smash.end, way[1], smash.state)
    expect(over.outcome).toBe('stopped')
    expect(b.tiles[over.end].kind).toBe('brittle')
  })

  test("none's picture is the level it comes on, nor plays its way through it", () => {
    const board = (l: { rows: string[]; tiles?: string[] }) => {
      const low = Math.min(...l.rows.join('').replaceAll('.', '').split('').map(Number))
      return `${l.rows.map((r) => r.replace(/\d/g, (c) => String(Number(c) - low)))}|${l.tiles ?? []}`
    }
    for (const c of COURSES)
    c.levels.forEach((level, i) => {
      for (const l of lessonsOf(c, i)) {
        expect(board(l.demo.level), l.key).not.toBe(board(level))
        const b = readLevel(level)
        let at = b.start
        let state = START_STATE
        let won = false
        for (const a of l.demo.way) {
          const m = act(b, at, a, state)
          if (m.outcome === 'won') won = true
          if (m.outcome !== 'stopped') break
          at = m.end
          state = m.state
        }
        expect(won, l.key).toBe(false)
      }
    })
  })

  test('no level lets anything happen before its lesson, wherever the cube can get to', () => {
    // (Each step a move can take, as the lesson that teaches it.)
    const LESSON_OF: Record<string, string> = { crack: 'cracked', smash: 'brittle', hop: 'spring', turn: 'arrow', brake: 'brake', switch: 'switch', portal: 'portal', quake: 'quake', rise: 'lava', seen: 'seen' }
    const taught = new Set<string>()
    const early: string[] = []
    LEVELS.forEach((level, i) => {
      for (const l of lessonsOf(ANYCUBE, i)) taught.add(l.key)
      // (Once all is taught, nothing can come early.)
      if (LESSONS.every((l) => l.key === 'seen' || taught.has(l.key))) return
      const b = readLevel(level)
      // Turning the view changes what a move does only where illusions are on.
      const actions: Action[] = level.seen ? [0, 1, 2, 3, 'left', 'right'] : [0, 1, 2, 3]
      const key = (cell: number, s: State) => `${cell}|${s.view}|${s.flipped}|${[...s.fallen].sort()}|${[...s.broken].sort()}|${Math.min(s.moves, 60)}`
      const been = new Set<string>()
      const queue: [number, State][] = [[b.start, START_STATE]]
      const happened = new Set<string>()
      while (queue.length) {
        const [cell, s] = queue.pop()!
        const k = key(cell, s)
        if (been.has(k)) continue
        been.add(k)
        for (const a of actions) {
          const m = act(b, cell, a, s)
          for (const step of m.steps) {
            // (Off the edge is taught with sliding, first; onto a lower column with dropping.)
            if (step.kind === 'drop') happened.add(step.y <= -VOID_DEPTH ? 'move' : 'drop')
            else if (LESSON_OF[step.kind]) happened.add(LESSON_OF[step.kind])
          }
          if (m.outcome === 'stopped') queue.push([m.end, m.state])
        }
      }
      for (const h of happened) if (!taught.has(h)) early.push(`${i + 1} ${h}`)
      // Nor does the fewest way turn the view before turning is taught.
      if (!taught.has('turn') && solve(b)?.some((a) => a === 'left' || a === 'right')) early.push(`${i + 1} turn`)
    })
    expect(early).toEqual([])
  }, 60_000)

  test('each picture is no bigger than the level it comes on', () => {
    const columns = (l: { rows: string[] }) => l.rows.join('').replaceAll('.', '').length
    for (const c of COURSES)
      c.levels.forEach((level, i) => {
        for (const l of lessonsOf(c, i)) expect(columns(l.demo.level), `${c.name} ${i + 1} ${l.key}`).toBeLessThanOrEqual(columns(level))
      })
  })
})

describe('played by script', () => {
  test('moves as the player sees them, and what is expected of them', () => {
    // Level 1 seen from its first corner: its row runs off up and to the left.
    const g = play(1)
    expect(() => g.input('ur dl', 'l R')).not.toThrow()
    expect(g.done).toEqual(['ur', 'dl', 'L', 'R'])
    expect(() => g.input('up')).toThrow()
  })

  test('random play finds the rules and the picture agreeing on every way the view makes', () => {
    const r = fuzz({ runs: 3000, steps: 40, seed: 11, set: 'mirage' })
    expect(r.illusions).toBeGreaterThan(0)
  }, 30_000)
})
