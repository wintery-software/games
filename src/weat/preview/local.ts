// A world of one player that runs in the page itself, for a picture of the game beside the game (components/
// WeatPreview.tsx): the game's own World on its own small land (ground.ts), told and heard as the server's is, so that
// all in it goes as it does in the game. Nothing of it is kept, and nothing of it is known to the world on the server.

import { economyNow } from '../economy'
import { World, type Here, type Runner } from '../game'
import type { Pack } from '../gear'
import { PACK_SLOTS } from '../gear'
import { lookOf } from '../look'
import type { FromWorld, News } from '../net'
import type { Host } from '../play'
import { GROUND, GROUND_Y, LANE } from './ground'

/** As the server has it (worker/weat.ts). */
const TICK_MS = 100
const DT_MAX_S = 0.3
/** A summer's noon, by the sun of the game's own place. */
const NOON = Date.UTC(2026, 5, 21, 20)
/** The way along the lane. */
export const ALONG = Math.PI / 2
const ID = 'preview'
/** There are no code stones here. */
const NO_CODE: Runner = { start: () => ({ asks: [] }), step: () => ({ asks: [] }), end: () => {} }

export class LocalWorld {
  readonly world: World
  readonly me: Here
  private from = Date.now()
  /** Before each turn of the world; and what has happened in it. */
  before: ((dt: number) => void) | null = null
  heard: ((news: readonly News[]) => void) | null = null

  constructor(rnd: () => number = Math.random) {
    this.world = new World(NO_CODE, GROUND, undefined, rnd, () => NOON + Date.now() - this.from, undefined, { isBuildable: true, hasRobots: 'placed', hasCars: false })
    // (It costs there what it does on the page about it, which goes by the same numbers.)
    this.world.setEconomy(economyNow())
    const at = { x: LANE.x, y: GROUND_Y, z: LANE.z, facing: ALONG }
    const pack: Pack = Array<null>(PACK_SLOTS).fill(null)
    this.me = this.world.join(ID, '', { ...at, id: ID, name: '', gender: 'female', look: lookOf(ID, 'female'), isMoving: false, health: 100, bag: {}, bombs: 0, life: { s: 0, dug: 0, put: 0, felled: 0, slain: 0, coins: 0 }, pack, land: GROUND.id })
    this.world.dev(ID, { do: 'be', isSafe: true, isTireless: true, hasEndlessRounds: false, speed: 1 })
  }

  /** On by `dt` s: what the page is told of it. */
  turn(dt: number): FromWorld[] {
    this.before?.(dt)
    this.world.tick(dt)
    const { all, each } = this.world.drain()
    // (Nothing is left lying here.)
    const news = all.news.filter((n) => n.t !== 'drop')
    this.world.drops.clear()
    this.heard?.(news)
    return [{ ...all, news }, ...each.map((e) => e.msg)]
  }
  hear(m: Parameters<World['hear']>[1]) {
    this.world.hear(ID, m)
  }
  /** Back where the lane begins. */
  home() {
    this.world.dev(ID, { do: 'go', x: LANE.x, z: LANE.z })
  }

  host = (keys: HTMLElement): Host => ({
    land: GROUND,
    keys,
    link: (hear, onLink) => {
      let isOpen = true
      // (As text, and later, as over the network: neither end has hold of what is the other's.)
      const later = (act: () => void) => queueMicrotask(() => isOpen && act())
      const tell = (m: FromWorld) => {
        const text = JSON.stringify(m)
        later(() => hear(JSON.parse(text)))
      }
      later(() => onLink(true))
      tell(this.world.hello(this.me))
      let at = performance.now()
      const timer = setInterval(() => {
        const now = performance.now()
        this.turn(Math.min(DT_MAX_S, (now - at) / 1000)).forEach(tell)
        at = now
      }, TICK_MS)
      return {
        send: (m) => {
          const text = JSON.stringify(m)
          later(() => this.hear(JSON.parse(text)))
        },
        close: () => {
          isOpen = false
          clearInterval(timer)
        },
      }
    },
  })
}
