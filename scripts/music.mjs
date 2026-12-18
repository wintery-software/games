// Cuts the background music (media/caromhall.m4a) into the parts the game plays one after another
// (src/billiards/sound.ts): decoded whole, the track would be 41 MB of samples, and more while decoding;
// a part is a few MB, and only the one playing and the next are kept. Each part runs on a little
// past its ends into its neighbours (the first back into the track's end, the last on into its
// start, as the music loops), and the two are mixed over that overlap, so no seam is heard.
//
//   node scripts/music.mjs
//
// Writes public/music/caromhall-<n>.m4a (AAC) and .webm (Opus, for browsers without AAC), and prints
// the numbers sound.ts plays them by. Needs ffmpeg with libopus.

import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const SOURCE = 'media/caromhall.m4a'
const PARTS = 8
/** Seconds each part runs past its ends. */
const OVERLAP = 0.1
const RATE = 48000

const ffmpeg = (args) => {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: 'inherit' })
  if (r.status !== 0) throw new Error(`ffmpeg ${args.join(' ')}`)
}
const probe = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', SOURCE], { encoding: 'utf8' })
const duration = Number(probe.stdout.trim())
if (!duration) throw new Error(`no ${SOURCE}`)

// The track with its end before it and its start after it, as plain samples.
const work = mkdtempSync(join(tmpdir(), 'music-'))
const wrapped = join(work, 'wrapped.wav')
ffmpeg([
  '-i', SOURCE,
  '-filter_complex',
  `[0]aresample=${RATE},asplit=3[a][b][c];` +
    `[a]atrim=start=${duration - OVERLAP},asetpts=PTS-STARTPTS[before];` +
    `[c]atrim=end=${OVERLAP},asetpts=PTS-STARTPTS[after];` +
    `[before][b][after]concat=n=3:v=0:a=1[out]`,
  '-map', '[out]', '-c:a', 'pcm_f32le', wrapped,
])

mkdirSync('public/music', { recursive: true })
const length = duration / PARTS
for (let i = 0; i < PARTS; i++) {
  // Part i is the track from i·length − OVERLAP to (i + 1)·length + OVERLAP: in the wrapped copy, OVERLAP later.
  const cut = ['-ss', (i * length).toFixed(6), '-t', (length + 2 * OVERLAP).toFixed(6), '-i', wrapped]
  const name = `public/music/caromhall-${i}`
  ffmpeg([...cut, '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', `${name}.m4a`])
  ffmpeg([...cut, '-c:a', 'libopus', '-b:a', '96k', `${name}.webm`])
}
rmSync(work, { recursive: true, force: true })
console.log(`MUSIC = { parts: ${PARTS}, length: ${length.toFixed(6)}, overlap: ${OVERLAP} }`)
