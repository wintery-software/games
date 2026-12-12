import { describe, expect, test, vi } from 'vitest'

// No WebGL here: a renderer that draws nothing.
vi.mock('../src/game/render', () => ({
  Renderer: class {
    scale = 1
    newRack() {}
    dispose() {}
    resize() {}
    draw() {}
    mark() {}
    drain() {
      return { x: 0, y: -100 }
    }
    toWorld() {
      return { x: 0, y: 0 }
    }
  },
}))

const { Match } = await import('../src/game/match')
const { position } = await import('../src/game/position')

const canvas = { addEventListener() {}, removeEventListener() {} } as unknown as HTMLCanvasElement
type Frames = { update(dt: number): void }

describe('a match from a seed', () => {
  for (const kind of ['played', 'scattered'] as const) {
    test(`${kind}: the match starts from the seed's position, and a fresh game from a rack`, () => {
      const m = new Match(canvas, 'ai', { held: true })
      const p = position(42, kind)
      m.newGame(p)
      expect(m.balls).toEqual(p.balls)
      expect(m.rules).toEqual(p.rules)
      expect(m.phase).toBe('aim')
      expect(m.ui().breaking).toBe(false)

      // The match plays on its own copy: the position stays as it was.
      m.balls[0].x += 10
      m.rules.groups[0] = null
      expect(position(42, kind)).toEqual(p)

      m.newGame()
      expect(m.balls.filter((b) => b.on)).toHaveLength(16)
      expect(m.rules.breaking).toBe(true)
    })
  }
})

describe('a played seed, replayed', () => {
  test('the shots, played out frame by frame, come to the seed’s position', () => {
    for (const seed of [42, 7, 1234]) {
      const p = position(seed, 'played')
      const m = new Match(canvas, 'duo', { held: true, sound: false })
      m.replay(p.replay!, p)
      expect(m.ui().replay).toEqual({ shot: 1, of: p.replay!.length })
      expect(m.rules.breaking).toBe(true)

      // The table as the last shot left it, as the replay ends on the position.
      let last: typeof m.balls | null = null
      const newGame = m.newGame.bind(m)
      m.newGame = (from) => {
        if (m.replaying) last = m.balls.map((b) => ({ ...b }))
        newGame(from)
      }
      for (let frame = 0; frame < 60 * 600 && m.replaying; frame++) (m as unknown as Frames).update(1 / 60)
      expect(m.replaying).toBeNull()
      expect(m.balls).toEqual(p.balls)
      expect(m.rules).toEqual(p.rules)
      expect(last).not.toBeNull()
      for (const b of p.balls) {
        const r = last!.find((x) => x.n === b.n)!
        expect(r.on).toBe(b.on)
        if (b.on) expect(Math.hypot(r.x - b.x, r.y - b.y)).toBeLessThan(0.01)
      }
    }
  }, 60_000)

  test('a skip, or the game starting, ends the replay on the position', () => {
    const p = position(42, 'played')
    const m = new Match(canvas, 'duo', { held: true, sound: false })
    m.replay(p.replay!, p)
    for (let i = 0; i < 120; i++) (m as unknown as Frames).update(1 / 60)
    m.skipReplay()
    expect(m.replaying).toBeNull()
    expect(m.balls).toEqual(p.balls)

    m.replay(p.replay!, p)
    m.begin()
    expect(m.replaying).toBeNull()
    expect(m.held).toBe(false)
    expect(m.balls).toEqual(p.balls)
  })
})
