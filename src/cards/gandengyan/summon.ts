// A minion seen at work: as its effect goes off, the minion itself comes up out of its hexagon on the table, does what it
// does, and goes back down into it; then its effect plays (acts.ts waits SUMMON_LEAD_MS for it). Filmed beforehand
// (vfx/gandengyan/summon-<card>.py), by its own light and the room's, and played where its token lies: the film's table is
// the token's own, its hexagon the token's picture. A card names its summon as data (its vfx's `summon`); nothing here
// names a card.

import * as THREE from 'three'

import { Film, type FilmName } from './film'
import type { Summon } from './vfx'

/** Each summon's film. */
const FILM_OF: Record<Summon, FilmName> = { abyssLord: 'summon-abyssLord' }
/** How bright the film was packed (film.py's LAYERS: its light over this). */
const PACKED = 4
/** How large a token lies on the table, as the room has it (room.ts, TOKEN): the films are of one as large as a card. */
const TOKEN = 1.12
/** The light the film gives the table about it, at its brightest. */
const GLOW = new THREE.Color(1, 0.36, 0.08)

type On = { film: Film; p: THREE.Vector3; t0: number }

export class Summons {
  readonly group = new THREE.Group()
  private films = new Map<Summon, Film>()
  private on: On[] = []

  constructor(private gl: THREE.WebGLRenderer) {}

  private filmOf(name: Summon) {
    let f = this.films.get(name)
    if (!f) {
      f = new Film(FILM_OF[name], this.gl)
      f.mesh.material.uniforms.light.value.setScalar(PACKED)
      this.films.set(name, f)
      this.group.add(f.mesh)
    }
    return f
  }

  /** Brought to this device, not yet opened. */
  fetch(name: Summon, steep: number) {
    this.filmOf(name).fetch(steep)
  }

  /** Every film, for the shaders to be made. */
  warm(steep: number, names: readonly Summon[]) {
    for (const n of names) this.fetch(n, steep)
    return [...this.films.values()].map((f) => f.mesh)
  }

  /** `name` comes up out of its token at `at` (on the baize), at `t0`. */
  start(name: Summon, at: THREE.Vector3, t0: number, steep: number) {
    const film = this.filmOf(name)
    film.load(steep)
    film.rewind()
    this.on = this.on.filter((o) => o.film !== film)
    this.on.push({ film, p: at.clone(), t0 })
  }

  /** As it is at `now`: how bright it lights the table, and where (null: it is over). */
  step(now: number, camera: THREE.Camera, steep: number): { p: THREE.Vector3; k: number; colour: THREE.Color } | null {
    for (const f of this.films.values()) f.hide()
    let glow: { p: THREE.Vector3; k: number; colour: THREE.Color } | null = null
    this.on = this.on.filter(({ film, p, t0 }) => {
      const ms = now - t0
      if (ms >= film.ms) return false
      film.show(ms, p, TOKEN, false, camera, steep)
      // (Its fire is at its brightest while it swings; none before it opens, none once it has closed.)
      const k = THREE.MathUtils.smoothstep(ms, 0, 200) * (1 - THREE.MathUtils.smoothstep(ms, film.ms * 0.8, film.ms))
      if (!glow || k > glow.k) glow = { p: p.clone().setY(60), k: 1.6 * k, colour: GLOW }
      return true
    })
    return glow
  }

  get isOn() {
    return this.on.length > 0
  }

  clear() {
    this.on = []
    for (const f of this.films.values()) f.unload()
  }

  dispose() {
    for (const f of this.films.values()) f.dispose()
    this.films.clear()
  }
}
