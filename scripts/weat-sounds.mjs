#!/usr/bin/env node
// Weat's sounds, cut from free recordings (all CC0) into public/sounds/weat: the short ones in one file,
// sounds.mp3, and the birds in another, bird-calls.mp3, with where each lies in it (s) in src/weat/sounds.json; and the
// loops, a file each.
//
//   node scripts/weat-sounds.mjs <folder>
//
// The folder holds the recordings, each pack unpacked in a folder of its own:
//   impact/    Kenney's "Impact Sounds", https://kenney.nl/assets/impact-sounds (its files named as in the Godot copy of it)
//   steps2/    "Different steps on wood, stone, leaves, gravel and mud", https://opengameart.org/content/different-steps-on-wood-stone-leaves-gravel-and-mud
//   rpg/       "80 CC0 RPG SFX", https://opengameart.org/content/80-cc0-rpg-sfx
//   thwack/    "Thwack Sounds", https://opengameart.org/content/thwack-sounds
//   meat/      "Ripping into Meat", https://opengameart.org/content/ripping-into-meat
//   steps/     "Fantozzi's Footsteps (Grass/Sand & Stone)", https://opengameart.org/content/fantozzis-footsteps-grasssand-stone
//   sfx/       "100 CC0 SFX", https://opengameart.org/content/100-cc0-sfx
//   sfx2/      "100 CC0 SFX #2", https://opengameart.org/content/100-cc0-sfx-2
//   material/  "100 CC0 metal and wood SFX", https://opengameart.org/content/100-cc0-metal-and-wood-sfx
//   water/     "40 CC0 water / splash / slime SFX", https://opengameart.org/content/40-cc0-water-splash-slime-sfx
//   mud/       "25 CC0 mud SFX", https://opengameart.org/content/25-cc0-mud-sfx
//   punch/     "Punch" (a punching bag's), https://opengameart.org/content/punch
//   swishes/   "Swishes Sound Pack", https://opengameart.org/content/swishes-sound-pack
//   cloth/     Kenney's "RPG Audio", https://kenney.nl/assets/rpg-audio
//   fuse/      "Simple Fuse Sound", https://opengameart.org/content/simple-fuse-sound
//   inat/      iNaturalist's, by number (only those given to the public, CC0): https://static.inaturalist.org/sounds/<number>.<wav, m4a, mp3 or mpga>
//   bsb/       BigSoundBank's, by number: https://bigsoundbank.com/UPLOAD/mp3/<number>.mp3
// Each is softened above 5 kHz, starts on its sound, fades out, and is as loud as the others.

import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const from = process.argv[2]
if (!from) throw new Error('node scripts/weat-sounds.mjs <folder of recordings>')
const OUT = new URL('../public/sounds/weat/', import.meta.url).pathname
const JSON_OUT = new URL('../src/weat/sounds.json', import.meta.url).pathname
const RATE = 44100
/** Between two in the one file (s): some decoders put a little of their own before it. */
const GAP_S = 0.15
/** The loudest 50 ms of a short sound, and the whole of a loop (root mean square). */
const LOUD = 0.2
const LOOP_LOUD = 0.1

/** `pack/name`, or `pack/name@from-to` (s) for a part of it, or `pack/name*rate` to play it slower. */
const many = (pack, ...names) => names.map((n) => `${pack}/${n}`)
const CLIPS = {
  'step-snow': many('bsb', '2890@0.3-0.8', '2890@2.64-3.2', '2890@3.88-4.4', '2890@5.04-5.6', '2890@6.24-6.8', '2890@7.41-7.95'),
  'step-water': [...many('water', 'splash_13', 'splash_14', 'splash_11'), ...many('sfx', 'splash_01', 'splash_02')],
  splash: many('water', 'splash_04', 'splash_08', 'splash_03'),

  'hit-plant': many('bsb', '1254@0.05-0.5', '1253@20.35-20.9'),
  'hit-earth': many('mud', 'mud_06', 'mud_10', 'mud_25', 'mud_24'),
  'hit-sand': many('steps', 'Fantozzi-SandR2*.8', 'Fantozzi-SandL2*.8'),
  'hit-stone': many('sfx2', 'sfx100v2_stones_01*.8', 'sfx100v2_stones_02*.8', 'sfx100v2_stones_03*.8'),
  'hit-wood': many('material', 'wood_hammer_01', 'wood_hammer_02', 'wood_hit_05', 'wood_hit_03'),
  'hit-metal': [...many('material', 'metal_hit_01', 'metal_sheet_05', 'metal_hit_03'), ...many('sfx', 'metal_03')],
  'hit-glass': many('sfx', 'glass_02'),

  'break-plant': many('bsb', '1254@0.05-0.6', '1253@11.4-12.1'),
  'break-earth': many('mud', 'mud_08', 'mud_12', 'mud_05', 'mud_13'),
  'break-sand': many('steps', 'Fantozzi-SandL1*.7', 'Fantozzi-SandR1*.7'),
  'break-wood': many('material', 'wood_breaking_01', 'wood_falling_02', 'wood_falling_04'),
  'break-metal': [...many('material', 'metal_slam_01'), ...many('sfx', 'metal_09', 'metal_10')],
  'break-glass': many('sfx2', 'sfx100v2_glass_02', 'sfx100v2_glass_03'),

  'put-plant': many('bsb', '1253@3.84-4.4', '1253@13.66-14.3'),
  'put-earth': many('mud', 'mud_11', 'mud_24*.85', 'mud_25*.85'),
  'put-sand': many('steps', 'Fantozzi-SandR3*.75', 'Fantozzi-SandL2*.75'),
  'put-wood': [...many('material', 'wood_hit_09', 'wood_hit_08'), ...many('sfx2', 'sfx100v2_wood_hit_01', 'sfx100v2_wood_hit_02')],
  'put-metal': many('sfx', 'metal_01', 'metal_07', 'metal_05'),
  'put-glass': many('sfx2', 'sfx100v2_glass_01*.85'),

  leg: [...many('material', 'metal_slam_01*.8'), ...many('sfx', 'metal_12*.9')],
  sheep: many('bsb', '2343', '2346', '2348'),
  say: many('sfx', 'plop_01', 'plop_02'),
  start: many('sfx', 'switch_01', 'switch_02'),

  swing: many('sfx2', 'sfx100v2_air_03*.7', 'sfx100v2_air_03*.8', 'sfx100v2_air_03*.62'),
  strike: [...many('sfx', 'hit_03', 'hit_04'), ...many('sfx2', 'sfx100v2_hit_01', 'sfx100v2_hit_02')],
  slain: many('mud', 'mud_03*.8', 'mud_05*.8', 'mud_04*.85'),
  spit: many('water', 'slime_04', 'slime_06'),
  burst: many('water', 'slime_09*.6', 'slime_13*.6'),
  eat: many('sfx', 'paper_01', 'paper_02'),
  treat: many('sfx', 'paper_03*.85', 'paper_04*.85'),
}
/**
 * Sounds of more than one recording at once: of each, how loud, and how much later than the first it begins (s). A
 * foot is a soft sole as it falls, and what is under it: it is that, and how long it goes on, that tells one ground
 * from another.
 */
const LAYERED = {
  // Concrete, brick and tile: a short, dry tap.
  'step-stone': [0, 1, 2, 3, 4].map((i) => [[`impact/footstep_concrete_00${i}*1.05`, 1], [`steps/Fantozzi-Stone${['L1', 'R1', 'L2', 'R2', 'L3'][i]}`, 0.36, 0.004]]),
  // Asphalt: duller, and rough.
  'step-asphalt': [0, 1, 2, 3, 4].map((i) => [[`impact/footstep_concrete_00${i}*.7`, 1], [`steps/Fantozzi-Sand${['L1', 'R1', 'L2', 'R2', 'L3'][i]}*.55`, 0.32, 0.012]]),
  // The same in the rain.
  'step-wet': [0, 1, 2, 3, 4].map((i) => [[`impact/footstep_concrete_00${i}*.8`, 0.7], [`sfx2/sfx100v2_footstep_wet_0${(i % 3) + 1}*${[0.8, 0.8, 0.8, 0.68, 0.7][i]}`, 0.8, 0.008]]),
  // Lawn: a soft brush. Grass gone dry: it crackles.
  'step-plant': ['2.75-3.4', '3.84-4.4', '4.77-5.35', '5.7-6.35', '10.62-11.2', '14.52-15.15'].map((at, i) => [[`bsb/1253@${at}`, 1], [`impact/footstep_grass_00${i % 5}@0-.25*.7`, 0.4]]),
  'step-dry': [0, 1, 2, 3, 4].map((i) => [[`impact/footstep_grass_00${i}@0-.25*.75`, 0.6], [`steps2/leaves0${(i % 2) + 1}*${[0.6, 0.62, 0.7, 0.54, 0.52][i]}`, 1, 0.006]]),
  // Bare earth: a dull thud, hardly anything over it.
  'step-earth': [0, 1, 2, 3, 4].map((i) => [[`impact/footstep_grass_00${i}@0-.2*.58`, 1], [`steps2/mud02*${[0.6, 0.66, 0.55, 0.7, 0.62][i]}`, 0.07, 0.01]]),
  // Gravel and bark: it crunches, and goes on.
  'step-gravel': ['L1', 'R1', 'L2', 'R2', 'L3', 'R3'].map((of, i) => [[`steps2/gravel*${[0.9, 1, 0.82, 1.06, 0.95, 0.87][i]}`, 0.9], [`steps/Fantozzi-Sand${of}*.9`, 0.6, 0.02], [`impact/footstep_concrete_00${i % 5}*.7`, 0.4]]),
  'step-sand': ['L1', 'R1', 'L2', 'R2', 'L3', 'R3'].map((of) => [[`steps/Fantozzi-Sand${of}*.6`, 1]]),
  // Boards: hollow.
  'step-wood': [0, 1, 2, 3, 4].map((i) => [[`impact/footstep_wood_00${i}`, 1], [`sfx2/sfx100v2_footstep_wood_0${(i % 4) + 1}*.9`, 0.35, 0.004]]),
  'step-metal': [0, 1, 2, 3, 4].map((i) => [[`impact/footstep_concrete_00${i}*.85`, 1], [`impact/impact_plate_light_00${i}*.7`, 0.4]]),
  'step-glass': [0, 1, 2, 3, 4].map((i) => [[`impact/footstep_concrete_00${i}*1.1`, 1], [`impact/impact_glass_light_00${i}*.7`, 0.2]]),

  // A thing picked up, or coins: a dull knock, low, short and soft. (The user's wish, 2026-12-22: never sharp.)
  pick: [0, 1, 2, 3, 4].map((i) => [[`impact/impact_wood_medium_00${i}@0-.09*.8`, 1], [`impact/impact_wood_heavy_00${i}@0-.09*.9`, 0.5]]),

  // A blade: only the air it parts; and as it strikes, itself, the blow and the flesh. (The user's choice, 2026-12-22.)
  'swing-blade': ['1.25', '1.4', '1.1'].map((rate) => [[`sfx2/sfx100v2_air_03@0-.28*${rate}`, 1]]),
  'strike-blade': [
    [['rpg/blade_01@0-.3*.9', 0.45], ['thwack/thwack-06@0-.3*.9', 0.8, 0.015], ['meat/rippingintomeat_0@24.18-24.42*1.1', 0.7, 0.03]],
    [['rpg/blade_02@0-.3*.9', 0.45], ['thwack/thwack-10@0-.3*.85', 0.8, 0.015], ['meat/rippingintomeat_0@14.84-15.06*1.1', 0.7, 0.03]],
    [['rpg/blade_03@0-.3*.9', 0.45], ['thwack/thwack-06@0-.3*.8', 0.8, 0.015], ['meat/rippingintomeat_0@1.84-2.06*1.1', 0.7, 0.03]],
  ],

  // A fist: the air and the sleeve; and as it lands, a dull, solid blow, with nothing sharp over it. (2026-12-22.)
  'swing-fist': [
    [['swishes/swish-10*.8', 1], ['swishes/swish-4*.75', 0.3], ['sfx2/sfx100v2_air_03@0-.13*.55', 0.4], ['cloth/cloth4@0.02-0.2', 0.5]],
    [['swishes/swish-11*.75', 1], ['swishes/swish-9*.8', 0.3], ['sfx2/sfx100v2_air_03@0-.13*.6', 0.4], ['cloth/cloth2@0-0.16', 0.45]],
    [['swishes/swish-12*.7', 1], ['swishes/swish-7*.8', 0.3], ['sfx2/sfx100v2_air_03@0-.13*.5', 0.4], ['cloth/cloth4@0.02-0.2*1.15', 0.5]],
    [['swishes/swish-13*.7', 1], ['swishes/swish-3*.85', 0.3], ['sfx2/sfx100v2_air_03@0-.13*.58', 0.4], ['cloth/cloth2@0-0.16*1.12', 0.45]],
  ],
  'strike-fist': ['01', '03', '04', '05'].map((n, i) => [[`punch/qubodupPunch${n}@0-.24*${[1, 1.05, 0.95, 1][i]}`, 1], [`thwack/thwack-06@0-.2*${[0.8, 0.75, 0.85, 0.7][i]}`, 0.45, 0.004]]),
}
/** The bomb's fuse: the one short recording, end over start, for as long as it burns. */
const FUSE = { of: 'fuse/fuse_0', s: 2.2, overS: 0.14 }

/** The birds, each heard only between two pitches (Hz), its own, and briefly: what else was about where it was recorded is left out. */
const BIRDS = {
  // American crow, rock pigeon, Eurasian collared-dove, mourning dove.
  'bird-crow': { band: [500, 5000], of: many('inat', '1029593@4.45-5.95', '1373620@4.4-5.85') },
  'bird-pigeon': { band: [180, 1100], of: many('inat', '988543@0.85-3.1', '436410@11.45-14.1') },
  'bird-collared-dove': { band: [350, 900], of: many('inat', '88197@2.75-4.35', '159841@49.2-51.85', '306643@1.35-3.95') },
  'bird-mourning-dove': { band: [350, 1100], of: many('inat', '743820@1.7-5.6', '6924@0.75-4.35') },
  // House finch, white-crowned sparrow, California scrub-jay; and a chaffinch in a wood at dawn.
  'bird-finch': { band: [1500, 5000], of: many('inat', '653017@18.3-21.45', '1918145@7-9.9') },
  'bird-sparrow': { band: [1700, 5000], of: many('inat', '784325@0.42-2.2', '838759@1.6-3.6', '838759@4.9-6.9') },
  'bird-jay': { band: [900, 4500], of: many('inat', '420103@15.65-17.8') },
  'bird-chaffinch': { band: [1500, 5000], of: many('bsb', '1906@99.8-102.8', '1906@108.6-111.6') },
  // Great horned owl, western screech-owl.
  'bird-horned-owl': { band: [180, 700], of: many('inat', '788277@1.1-3.95', '305906@1.1-3.55') },
  'bird-screech-owl': { band: [450, 1300], of: many('inat', '1814408@1.45-3.4') },
}

/** Each goes round: `s` of it from `at`, its end laid over its start. */
const LOOPS = {
  wind: { of: 'bsb/0908', at: 5.5, s: 28, soft: 1600 },
  water: { of: 'sfx2/sfx100v2_loop_water_02', at: 0, s: 7.4, soft: 4000 },
  wheels: { of: 'sfx2/sfx100v2_loop_machine_01', at: 0, s: 6.2, soft: 3000 },
  propeller: { of: 'bsb/3546', at: 8, s: 9, soft: 3000 },
}
const LOOP_OVER_S = 1.2
/** More of it at each end of the file: a decoder may add its own there. */
const LOOP_SPARE_S = 0.5

function ffmpeg(args, input) {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-y', ...args], { input, maxBuffer: 1 << 30 })
  if (r.status) throw new Error(`${args.join(' ')}\n${r.stderr}`)
  return r.stdout
}
function fileOf(of) {
  const [pack, name] = of.split('/')
  const seen = readdirSync(join(from, pack), { recursive: true }).filter((f) => new RegExp(`(^|/)${name}\\.(ogg|mp3|wav|m4a|mpga)$`).test(f))
  if (!seen.length) throw new Error(`no ${of}`)
  return join(from, pack, seen[0])
}
function read(of, { at, s, rate = 1, low = 50, soft = 5000 }) {
  const out = ffmpeg([...(at === undefined ? [] : ['-ss', String(at), '-t', String(s)]), '-i', fileOf(of), '-af', `aresample=${RATE},asetrate=${Math.round(RATE * rate)},aresample=${RATE},highpass=f=${low}${low > 50 ? `,highpass=f=${low}` : ''},lowpass=f=${soft},lowpass=f=${soft}`, '-ac', '1', '-f', 'f32le', '-'])
  return new Float32Array(out.buffer.slice(out.byteOffset, out.byteOffset + (out.length & ~3)))
}
const rms = (a, i = 0, j = a.length) => {
  let s = 0
  for (let k = i; k < j; k++) s += a[k] ** 2
  return Math.sqrt(s / (j - i))
}
/** As loud as asked, unless that would clip. */
function scale(a, k) {
  const most = a.reduce((m, v) => Math.max(m, Math.abs(v)), 0)
  const by = Math.min(k, 0.95 / most)
  return a.map((v) => v * by)
}
/** A sound that swells slowly (grass, snow) starts nearer its loudest, and ends sooner: the foot is heard as it falls. */
const isSwelling = (name, of) => name === 'step-snow' || (name === 'step-plant' && of.startsWith('bsb/'))
const STEP_S = 0.36
function clip(spec, isShort, band, isBird = !!band) {
  const [, of, part, rate] = spec.match(/^([^@*]+)(?:@([\d.-]+))?(?:\*([\d.]+))?$/)
  const [at, to] = part?.split('-').map(Number) ?? []
  const a = read(of, { at, s: to - at, rate: rate ? Number(rate) : 1, low: band?.[0], soft: band?.[1] })
  const w = Math.round(RATE * 0.01)
  const parts = Array.from({ length: Math.floor(a.length / w) }, (_, i) => rms(a, i * w, (i + 1) * w))
  const top = Math.max(...parts)
  const first = Math.max(0, parts.findIndex((v) => v > top * (isShort ? 0.4 : 0.12)) * w - Math.round(RATE * 0.004))
  const last = Math.min(a.length, isShort ? first + STEP_S * RATE : Infinity, (parts.findLastIndex((v) => v > top * 0.03) + 2) * w)
  const cut = a.slice(first, last)
  // (A bird comes in and goes out softly, and the air it was recorded in with it.)
  const [rise, fade] = [RATE * (isShort ? 0.012 : isBird ? 0.05 : 0.004), Math.min(RATE * (isShort ? 0.16 : isBird ? 0.3 : 0.06), cut.length / 2)]
  for (let i = 0; i < cut.length; i++) cut[i] *= Math.min(1, i / rise, (cut.length - 1 - i) / fade)
  return scale(cut, LOUD / loudOf(cut))
}
/** The loudest 50 ms of it. */
function loudOf(a) {
  const w = Math.round(RATE * 0.01)
  let loud = 0
  for (let i = 0; i < a.length; i += w) loud = Math.max(loud, rms(a, i, Math.min(a.length, i + w * 5)))
  return loud
}
/** More than one at once (LAYERED). Of some, other pitches are kept (Hz): a blade's highs, and none of what is picked up or of a fist. */
const LAYERED_BAND = { 'swing-blade': [60, 6500], 'strike-blade': [60, 6500], pick: [50, 700], 'swing-fist': [120, 2600], 'strike-fist': [50, 2200] }
function layered(name, layers) {
  const parts = layers.map(([spec, k, late = 0]) => ({ a: clip(spec, isSwelling(name, spec), LAYERED_BAND[name], false), k, at: Math.round(late * RATE) }))
  const all = new Float32Array(Math.max(...parts.map((p) => p.at + p.a.length)))
  for (const { a, k, at } of parts) a.forEach((v, i) => (all[at + i] += v * k))
  return scale(all, LOUD / loudOf(all))
}
/** `b` laid on from sample `at`, over what is there, one out as the other comes in. */
function over(a, b, at) {
  const n = a.length - at
  const out = new Float32Array(at + b.length)
  out.set(a)
  for (let i = 0; i < b.length; i++) {
    const k = i < n ? i / n : 1
    out[at + i] = i < n ? a[at + i] * Math.cos((k * Math.PI) / 2) + b[i] * Math.sin((k * Math.PI) / 2) : b[i]
  }
  return out
}
const save = (a, file, bits) => ffmpeg(['-f', 'f32le', '-ar', String(RATE), '-ac', '1', '-i', '-', '-b:a', bits, join(OUT, file)], Buffer.from(a.buffer, a.byteOffset, a.byteLength))

const all = Object.entries(CLIPS).map(([name, specs]) => [name, specs.map((c) => clip(c, isSwelling(name, c)))])
for (const [name, clips] of Object.entries(LAYERED)) all.push([name, clips.map((layers) => layered(name, layers))])
{
  const one = read(FUSE.of, {})
  let a = one
  while (a.length < RATE * FUSE.s) a = over(a, one, a.length - Math.round(RATE * FUSE.overS))
  a = a.slice(0, RATE * FUSE.s)
  for (let i = 0; i < a.length; i++) a[i] *= Math.min(1, i / (RATE * 0.05), (a.length - 1 - i) / (RATE * 0.05))
  all.push(['fuse', [scale(a, LOUD / rms(a))]])
}
/** Lays them one after another in a file; where each lies in it. */
function lay(all, file, bits) {
  const where = {}
  const laid = []
  let at = GAP_S
  for (const [name, clips] of all)
    where[name] = clips.map((c) => {
      laid.push([at, c])
      const is = [+at.toFixed(3), +(c.length / RATE).toFixed(3)]
      at += c.length / RATE + GAP_S
      return is
    })
  const sheet = new Float32Array(Math.ceil(at * RATE))
  for (const [s, c] of laid) sheet.set(c, Math.round(+s.toFixed(3) * RATE))
  save(sheet, file, bits)
  console.log(`${file}: ${laid.length} clips, ${at.toFixed(1)} s`)
  return where
}
const clips = lay(all, 'sounds.mp3', '80k')
const birds = lay(Object.entries(BIRDS).map(([name, b]) => [name, b.of.map((c) => clip(c, false, b.band))]), 'bird-calls.mp3', '64k')

const loops = {}
for (const [name, l] of Object.entries(LOOPS)) {
  const a = read(l.of, { at: l.at, s: l.s + LOOP_OVER_S, soft: l.soft })
  const n = Math.round(l.s * RATE)
  // What comes after its end is laid over its start.
  const round = a.slice(0, n)
  for (let i = n; i < a.length; i++) {
    const k = (i - n) / (a.length - n)
    round[i - n] = a[i] * Math.cos((k * Math.PI) / 2) + round[i - n] * Math.sin((k * Math.PI) / 2)
  }
  const spare = Math.round(LOOP_SPARE_S * RATE)
  const out = new Float32Array(n + spare * 2)
  for (let i = 0; i < out.length; i++) out[i] = round[(i - spare + n) % n]
  save(scale(out, LOOP_LOUD / rms(out)), `${name}.mp3`, '56k')
  loops[name] = [LOOP_SPARE_S, +(LOOP_SPARE_S + n / RATE).toFixed(3)]
}
/** Where each sound lies goes with the one file it lies in: the page asks for that very file, never one it kept from before. */
const versionOf = (file) => createHash('sha256').update(readFileSync(join(OUT, file))).digest('hex').slice(0, 8)
const files = { clips: `sounds.mp3?v=${versionOf('sounds.mp3')}`, birds: `bird-calls.mp3?v=${versionOf('bird-calls.mp3')}` }
writeFileSync(JSON_OUT, `${JSON.stringify({ files, clips, birds, loops }, null, 1).replace(/\[\s+([\d.]+),\s+([\d.]+)\s+\]/g, '[$1, $2]')}\n`)
