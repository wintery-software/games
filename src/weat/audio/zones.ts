// The room the player is in, as it is heard: each of its zones through the doors between (acoustics.ts), and what of a
// sound rings on in one with hard walls (echo.ts).

import type { SoundKind } from '@/shared/settings'
import type { Acoustics, Heard } from '../acoustics'
import { echoOf, type Size } from '../echo'
import type { RoomZoneId } from '../rooms'
import { deskNow, levelOf, onSilence, type Desk } from './desk'

/** From this share of as far as it is heard on, less rings, down to nothing where it ends. */
const RINGS_TO = 0.8
/** How loud what rings on is, beside the sound itself. */
const ECHO_GAIN = 1
/** What rings on is evened with the shots: in a room that echoes, it is they that ring. */
const RINGS_WITH: SoundKind = 'guns'
/** A zone's sounds are heard anew as its doors open and shut so soon (s); and are gone so soon for one who has left the room. */
const TURNS_S = 0.05
const GONE_S = 0.35

type Way = { into: GainNode; hz: BiquadFilterNode; gain: GainNode }
/** A zone: the way of each kind of sound in it to the desk, made as the first of it is heard; and as they are let through now. */
type Zone = { desk: Desk; ways: Map<`${SoundKind}${'' | ' bright'}`, Way>; echo: ConvolverNode | null; now: Heard }
const zones = new Map<RoomZoneId, Zone>()
onSilence((c) => {
  if (!c) zones.clear()
})

function wayOf(zone: Zone, kind: SoundKind, isBright = false) {
  const key = `${kind}${isBright ? ' bright' : ''}` as const
  const is = zone.ways.get(key)
  if (is) return is
  const { c, strips } = zone.desk
  const [into, hz, gain] = [c.createGain(), c.createBiquadFilter(), c.createGain()]
  hz.type = 'lowpass'
  hz.frequency.value = zone.now.hz
  gain.gain.value = zone.now.gain
  into.connect(hz).connect(gain).connect(strips[kind][isBright ? 'bright' : 'into'])
  const made = { into, hz, gain }
  zone.ways.set(key, made)
  return made
}
function echoIn(zone: Zone, size: Size) {
  const { c } = zone.desk
  const ears = echoOf(size, c.sampleRate, Math.random)
  const buffer = c.createBuffer(2, ears[0].length, c.sampleRate)
  ears.forEach((a, i) => buffer.copyToChannel(a as Float32Array<ArrayBuffer>, i))
  const echo = c.createConvolver()
  echo.buffer = buffer
  const loud = c.createGain()
  loud.gain.value = ECHO_GAIN
  echo.connect(loud).connect(wayOf(zone, RINGS_WITH).hz)
  return echo
}

/** The room the player is in now: how each of its zones is heard, and which echo, each by how large it is; null: none with any. Told every frame. */
export function setAcoustics(now: { heard: Acoustics; echoes: ReadonlyMap<RoomZoneId, Size> } | null) {
  const desk = deskNow()
  if (!desk) return
  const { c } = desk
  for (const [id, zone] of zones) {
    if (zone.desk === desk && now?.heard.has(id)) continue
    zones.delete(id)
    if (zone.desk.c.state !== 'closed') for (const { gain } of zone.ways.values()) gain.gain.setTargetAtTime(0, zone.desk.c.currentTime, GONE_S)
  }
  for (const [id, heard] of now?.heard ?? []) {
    let zone = zones.get(id)
    if (!zone) {
      zones.set(id, (zone = { desk, ways: new Map(), echo: null, now: heard }))
      const size = now!.echoes.get(id)
      if (size) zone.echo = echoIn(zone, size)
    }
    if (Math.abs(heard.gain / zone.now.gain - 1) < 0.01 && Math.abs(heard.hz / zone.now.hz - 1) < 0.01) continue
    zone.now = heard
    for (const { gain, hz } of zone.ways.values()) {
      gain.gain.setTargetAtTime(heard.gain, c.currentTime, TURNS_S)
      hz.frequency.setTargetAtTime(heard.hz, c.currentTime, TURNS_S)
    }
  }
}

/** Where a sound of that kind goes that is made in the zone; null: there is no such zone now. */
export function zoneOut(desk: Desk, id: RoomZoneId | null | undefined, kind: SoundKind, isBright = false): AudioNode | null {
  const zone = id ? zones.get(id) : undefined
  return zone?.desk === desk ? wayOf(zone, kind, isBright).into : null
}
export const isEchoing = (id: RoomZoneId | null | undefined) => !!(id && zones.get(id)?.echo)
/** So much of a sound rings on there, `share` of as far off as it is heard. (Wherever in it one stands, the walls give back as much; but where it is no more heard, nor are they.) */
export function ring(source: AudioNode, id: RoomZoneId, kind: SoundKind, k: number, share: number) {
  const { desk, echo } = zones.get(id)!
  const sent = desk.c.createGain()
  sent.gain.value = k * Math.min(1, (1 - share) / (1 - RINGS_TO)) * (kind === RINGS_WITH ? 1 : levelOf(kind))
  source.connect(sent).connect(echo!)
}
