#!/usr/bin/env node
// Weat's guns, cut from BigSoundBank's recordings (all CC0) into public/sounds/weat/gun-*.mp3 and reload.mp3.
//
//   node scripts/weat-gun-sounds.mjs <folder>
//
// The folder holds them by number, from https://bigsoundbank.com/UPLOAD/mp3/<number>.mp3: 0397 (a Winchester Magnum),
// 0438 (a .357 Magnum), 2853 and 2854 (a shotgun), 1984 (a pistol cocked), 1990 and 1991 (a magazine put in).
// Each is softened above 5 kHz, starts on its sound and fades out before its echo.
//
// A pistol filled is cut from one take, `reload.wav`, in the same folder: zer0_sol's "Handgun Reload Sound Effect" (CC0),
// https://opengameart.org/content/handgun-reload-sound-effect. reload-pistol.mp3 (the next magazine put in, the slide
// racked) is the user's choice of 2026-12-23: leave it as it is.

import { spawnSync } from 'node:child_process'
import { join } from 'node:path'

const from = process.argv[2]
if (!from) throw new Error('node scripts/weat-gun-sounds.mjs <folder of recordings>')
const OUT = new URL('../public/sounds/weat/', import.meta.url).pathname
const RATE = 44100

/** Each: the parts it is put together of, one after the other: [recording, from, to (s), how fast it is played]. */
const CUTS = {
  'gun-rimfireRifle': [['0438', 0, 0.42, 1.35]],
  'gun-pistol': [['0438', 0, 0.55, 1.1]],
  'gun-revolver': [['0438', 0, 0.75, 0.88]],
  'gun-shotgun': [['2854', 0.03, 0.75, 0.95]],
  'gun-huntingRifle': [['0397', 1, 1.85, 0.95]],
  reload: [['1990', 0.28, 0.75, 1], ['1991', 0.2, 0.7, 1], ['1984', 0.02, 0.45, 1]],
}

for (const [name, parts] of Object.entries(CUTS)) {
  const args = parts.flatMap(([n]) => ['-i', join(from, `${n}.mp3`)])
  const chains = parts.map(([, a, z, k], i) => {
    const s = (z - a) / k
    return `[${i}]atrim=${a}:${z},asetpts=PTS-STARTPTS,aformat=channel_layouts=mono,aresample=${RATE},asetrate=${Math.round(RATE * k)},aresample=${RATE},afade=t=out:st=${(s * 0.35).toFixed(3)}:d=${(s * 0.65).toFixed(3)}:curve=qsin[p${i}]`
  })
  const filter = `${chains.join(';')};${parts.map((_, i) => `[p${i}]`).join('')}concat=n=${parts.length}:v=0:a=1,lowpass=f=5000,acompressor=threshold=-14dB:ratio=3:attack=1:release=60,loudnorm=I=-18:TP=-2,aresample=${RATE}`
  const { status, stderr } = spawnSync('ffmpeg', ['-y', '-v', 'error', ...args, '-filter_complex', filter, '-ac', '1', '-b:a', '96k', join(OUT, `${name}.mp3`)], { encoding: 'utf8' })
  if (status) throw new Error(`${name}: ${stderr}`)
}

/** Of the take: from where, for how long (s), as loud as each other as they are in it. Fast at its beginning, its end faded over 0.06 s. */
const PISTOL_GAIN = 0.6
const PISTOL = { 'reload-pistol-drop': [0.0967, 0.115], 'reload-pistol': [0.6006, 0.703] }
for (const [name, [at, s]] of Object.entries(PISTOL)) {
  const filter = `atrim=${at}:${at + s},asetpts=PTS-STARTPTS,aresample=${RATE},asetrate=${Math.round(RATE * 0.9)},aresample=${RATE},highpass=f=60,lowpass=f=6000,afade=t=in:d=0.002,afade=t=out:st=${(s / 0.9 - 0.06).toFixed(3)}:d=0.06,volume=${PISTOL_GAIN}`
  const { status, stderr } = spawnSync('ffmpeg', ['-y', '-v', 'error', '-i', join(from, 'reload.wav'), '-af', filter, '-ac', '1', '-b:a', '80k', join(OUT, `${name}.mp3`)], { encoding: 'utf8' })
  if (status) throw new Error(`${name}: ${stderr}`)
}
