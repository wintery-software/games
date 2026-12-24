#!/usr/bin/env node
// Weat's guns, cut from BigSoundBank's recordings (all CC0) into public/sounds/weat/gun-*.mp3, and what is heard as they are filled, reload-*.mp3.
//
//   node scripts/weat-gun-sounds.mjs <folder> [names…]      (only those, with names)
//
// The folder holds them by number, from https://bigsoundbank.com/UPLOAD/mp3/<number>.mp3: 0397 (a Winchester Magnum),
// 0438 (a .357 Magnum), 2853 and 2854 (a shotgun), 1984 (a pistol cocked), 1990 and 1991 (a magazine put in).
// Each is softened above 5 kHz, starts on its sound and fades out before its echo.
//
// A pistol filled is cut from one take, `reload.wav`, in the same folder: zer0_sol's "Handgun Reload Sound Effect" (CC0),
// https://opengameart.org/content/handgun-reload-sound-effect. reload-pistol.mp3 (the next magazine put in, the slide
// racked) is the user's choice of 2026-12-23: leave it as it is.
//
// The rifles, the submachine gun and how they are filled are from the USC and Sunset Editorial sound effects libraries
// (CC0), https://archive.org/details/SSE_Library_GUNS (GUN….wav, without the names' `_CS_USC`, `;` and `,`, a `_` for
// each space), https://archive.org/details/SSE_Library_BULLETS (BLLT….wav, named in the same way) and
// https://archive.org/details/Red_Library_Guns_Misc (R….wav, named in the same way).

import { spawnSync } from 'node:child_process'
import { join } from 'node:path'

const [from, ...only] = process.argv.slice(2)
const isWanted = ([name]) => !only.length || only.includes(name)
/** A recording by its name, or a number of BigSoundBank's. */
const fileOf = (n) => join(from, n.endsWith('.wav') ? n : `${n}.mp3`)
if (!from) throw new Error('node scripts/weat-gun-sounds.mjs <folder of recordings>')
const OUT = new URL('../public/sounds/weat/', import.meta.url).pathname
const RATE = 44100

/** Each: the parts it is put together of, one after the other: [recording, from, to (s), how fast it is played, how loud (1 if not said), when (s): with that said, it lies over the others]. */
const CUTS = {
  'gun-rimfireRifle': [['0438', 0, 0.42, 1.35]],
  'gun-pistol': [['0438', 0, 0.55, 1.1]],
  'gun-revolver': [['0438', 0, 0.75, 0.88]],
  'gun-shotgun': [['2854', 0.03, 0.75, 0.95]],
  'gun-huntingRifle': [['0397', 1, 1.85, 0.95]],
  // (Its bolt is worked at once after the shot.)
  'gun-t3x': [['GUNRif_Rifle_shots.wav', 0.035, 0.5, 0.9], ['GUNMech_Cocking_bolt_action_rifle_indoors.wav', 2.34, 2.84, 1.1, 0.22]],
  'gun-ar15': [['GUNRif_Very_sharp_small_rifle_fire.wav', 0.015, 0.6, 0.92]],
  'gun-ddm4': [['GUNRif_Very_sharp_small_rifle_fire.wav', 2.075, 2.6, 1.05]],
  'gun-ak47': [['GUNRif_30_30_rifle_shots.wav', 3.94, 4.5, 1]],
  'gun-mcx': [['R30-21-Pistol_or_Rifle_Single_Shots.wav', 6.415, 7, 0.9]],
  'gun-mp5': [['GUNAuto_Tommy_gun_busts_machine_gun.wav', 1.945, 2.36, 1.12]],
  // (Pistols and what fires fast: each short and dry, that one shot is over before the next.)
  'gun-p320': [['2854', 0.055, 0.25, 1.3, 0.35, 0], ['R30-21-Pistol_or_Rifle_Single_Shots.wav', 2.545, 3, 1.08, 1, 0]],
  'gun-p365': [['GUNRif_Very_sharp_small_rifle_fire.wav', 2.075, 2.42, 1.22]],
  'gun-pdp': [['R09-71-Rapid_Gun_Shots.wav', 1.493, 1.9, 0.84]],
  'gun-glock18': [['R09-71-Rapid_Gun_Shots.wav', 0.542, 0.76, 1.08]],
  'gun-staccato': [['R09-71-Rapid_Gun_Shots.wav', 1.935, 2.32, 1.1]],
  'gun-vector': [['R09-71-Rapid_Gun_Shots.wav', 0.795, 1.02, 0.84]],
  'gun-sr25': [['0397', 1.01, 1.62, 1.18, 1, 0], ['GUNRif_Very_sharp_small_rifle_fire.wav', 0.015, 0.4, 0.8, 0.8, 0]],
  'gun-m14': [['2854', 0.055, 0.4, 0.75, 0.7, 0], ['GUNRif_Active_rifle_fire.wav', 0.965, 1.6, 0.92, 0.7, 0]],
  'gun-svd': [['GUNRif_Rifle_shots_hollow_reverb.wav', 5.055, 5.72, 0.95]],
  'gun-axmc': [['0397', 1, 1.75, 0.8], ['GUNMech_Cocking_bolt_action_rifle_indoors.wav', 2.34, 2.84, 1, 0.2]],
  'gun-m82': [['2854', 0.055, 0.45, 0.55, 1, 0], ['0397', 1.01, 1.72, 0.6, 1, 0]],
  // (A crack, and what is loose rattles.)
  'gun-burst': [['R23-27-Rifle_Blast.wav', 2.205, 2.5, 1.25], ['R28-36-Handling_and_Rattling_Rifle.wav', 1.17, 1.75, 1.1, 0.5]],
}

for (const [name, parts] of Object.entries(CUTS).filter(isWanted)) {
  const args = parts.flatMap(([n]) => ['-i', fileOf(n)])
  const chains = parts.map(([, a, z, k, loud = 1, at = 0], i) => {
    const s = (z - a) / k
    return `[${i}]atrim=${a}:${z},asetpts=PTS-STARTPTS,aformat=channel_layouts=mono,aresample=${RATE},asetrate=${Math.round(RATE * k)},aresample=${RATE},afade=t=out:st=${(s * 0.35).toFixed(3)}:d=${(s * 0.65).toFixed(3)}:curve=qsin,volume=${loud}${at ? `,adelay=${at * 1000}` : ''}[p${i}]`
  })
  const filter = `${chains.join(';')};${parts.map((_, i) => `[p${i}]`).join('')}${parts[0][5] === undefined ? `concat=n=${parts.length}:v=0:a=1` : `amix=inputs=${parts.length}:normalize=0`},lowpass=f=5000,acompressor=threshold=-14dB:ratio=3:attack=1:release=60,loudnorm=I=-18:TP=-2,aresample=${RATE}`
  const { status, stderr } = spawnSync('ffmpeg', ['-y', '-v', 'error', ...args, '-filter_complex', filter, '-ac', '1', '-b:a', '96k', join(OUT, `${name}.mp3`)], { encoding: 'utf8' })
  if (status) throw new Error(`${name}: ${stderr}`)
}

/** Of the take: from where, for how long (s), as loud as each other as they are in it. Fast at its beginning, its end faded over 0.06 s. */
const PISTOL_GAIN = 0.6
const PISTOL = { 'reload-pistol-drop': [0.0967, 0.115], 'reload-pistol': [0.6006, 0.703] }
for (const [name, [at, s]] of Object.entries(PISTOL).filter(isWanted)) {
  const filter = `atrim=${at}:${at + s},asetpts=PTS-STARTPTS,aresample=${RATE},asetrate=${Math.round(RATE * 0.9)},aresample=${RATE},highpass=f=60,lowpass=f=6000,afade=t=in:d=0.002,afade=t=out:st=${(s / 0.9 - 0.06).toFixed(3)}:d=0.06,volume=${PISTOL_GAIN}`
  const { status, stderr } = spawnSync('ffmpeg', ['-y', '-v', 'error', '-i', join(from, 'reload.wav'), '-af', filter, '-ac', '1', '-b:a', '80k', join(OUT, `${name}.mp3`)], { encoding: 'utf8' })
  if (status) throw new Error(`${name}: ${stderr}`)
}

/** Guns filled: the parts one after the other, each whole, [recording, from, to (s), how fast it is played (1 if not said)], the loudest as loud as in the others. */
const CLIP = 'GUNMech_Loading_a_clip_into_a_rifle.wav'
const BOLT = 'GUNMech_Cocking_bolt_action_rifle_indoors.wav'
const CLOSE = 'R12-24-Rifle_Cocking_Close.wav'
const LARGE = 'R11-50-Cocking_Rifle.wav'
const CASES = 'BLLTShel_Ejecting_shells_from_357_magnum_pistol.wav'
const ROUNDS = 'BLLTShel_Loading_cartridges_into_a_rifle.wav'
const PUMP = 'R12-26-Guns_Cocking.wav'
const PEAK_DB = -3
const FILLED = {
  'reload-rifle-out': [[CLIP, 1.375, 1.57]],
  'reload-rifle': [[CLIP, 4.58, 5], [CLIP, 5.65, 6]],
  'reload-bolt-out': [[BOLT, 0.19, 0.8]],
  'reload-bolt': [[CLIP, 4.58, 5], [BOLT, 2.33, 2.9]],
  'reload-marksman-out': [[CLOSE, 0.12, 0.42]],
  'reload-marksman': [[CLIP, 4.58, 5], [CLOSE, 2.15, 2.62]],
  'reload-heavy-out': [[LARGE, 1.74, 2.25]],
  'reload-heavy': [[CLIP, 4.58, 5], [LARGE, 5.22, 5.98]],
  'reload-cylinder-out': [[CASES, 22.76, 23.98]],
  'reload-cylinder-1': [[CASES, 4.04, 4.17]],
  'reload-cylinder-2': [[CASES, 9.285, 9.42]],
  'reload-cylinder-3': [[CASES, 15.665, 15.83]],
  'reload-cylinder': [[CASES, 19.645, 20.05]],
  // (A shell is bigger than a round, and sounds lower.)
  'reload-shell-1': [[ROUNDS, 4.06, 4.26, 0.85]],
  'reload-shell-2': [[ROUNDS, 8.4, 8.62, 0.85]],
  'reload-shell-3': [[ROUNDS, 15.11, 15.3, 0.85]],
  'reload-shell': [[PUMP, 2.3, 2.98]],
  'reload-round-1': [[ROUNDS, 6.48, 6.7]],
  'reload-round-2': [[ROUNDS, 8.94, 9.1]],
  'reload-round-3': [[ROUNDS, 15.36, 15.56]],
  'reload-round': [[BOLT, 2.33, 2.9]],
}
for (const [name, parts] of Object.entries(FILLED).filter(isWanted)) {
  const chains = parts.map(([, a, z, k = 1], i) => {
    const s = (z - a) / k
    const out = Math.min(0.06, s / 3)
    return `[${i}]atrim=${a}:${z},asetpts=PTS-STARTPTS,aformat=channel_layouts=mono,aresample=${RATE},${k === 1 ? '' : `asetrate=${Math.round(RATE * k)},aresample=${RATE},`}afade=t=in:d=0.004,afade=t=out:st=${(s - out).toFixed(3)}:d=${out.toFixed(3)}[p${i}]`
  })
  const make = (gain, ...out) => spawnSync('ffmpeg', ['-y', '-v', 'info', ...parts.flatMap(([n]) => ['-i', fileOf(n)]), '-filter_complex', `${chains.join(';')};${parts.map((_, i) => `[p${i}]`).join('')}concat=n=${parts.length}:v=0:a=1,highpass=f=60,lowpass=f=5000,volume=${gain}dB,volumedetect`, '-ac', '1', ...out], { encoding: 'utf8' })
  const peak = +make(0, '-f', 'null', '-').stderr.match(/max_volume: (-?[\d.]+)/)[1]
  const { status, stderr } = make(PEAK_DB - peak, '-b:a', '80k', join(OUT, `${name}.mp3`))
  if (status) throw new Error(`${name}: ${stderr}`)
}
