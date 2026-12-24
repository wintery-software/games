// The sounds of the cars people flee in (src/weat/traffic.ts), out of real recordings, all CC0, by number from
// BigSoundBank (https://bigsoundbank.com/UPLOAD/mp3/<number>.mp3): node scripts/weat-car-sounds.mjs <folder of them>
//   0388  a car goes by at 50 km/h, once
//   0850  a car's horn, two short ones, one after the other
// The horns by make, horn-<make>-short.mp3 and -long.mp3, were cut the same way from https://freesound.org/s/571322/
// (a Honda Civic's), 164627 (Korean), 505322 (a Mercedes S63's) and 732545 (a Ford Fiesta's), all CC0: a short press, and one held.
// Softened, and as loud as the others (scripts/weat-sounds.mjs).

import { spawnSync } from 'node:child_process'
import { join } from 'node:path'

const from = process.argv[2]
if (!from) throw new Error('node scripts/weat-car-sounds.mjs <folder of recordings>')
const OUT = new URL('../public/sounds/weat/', import.meta.url).pathname
const SOUNDS = {
  'car-pass': { of: '0388', filter: 'atrim=13.4:19.4,asetpts=PTS-STARTPTS,lowpass=f=2600,lowpass=f=4000,afade=t=in:d=0.9,afade=t=out:st=2.6:d=3.4,volume=-1dB' },
  'car-horn': { of: '0850', filter: 'asplit[a][b];[a]atrim=0.12:0.42,asetpts=PTS-STARTPTS,afade=t=out:st=0.24:d=0.06[c];[b]atrim=1.86:2.3,asetpts=PTS-STARTPTS,afade=t=out:st=0.36:d=0.08[d];[c][d]concat=n=2:v=0:a=1,lowpass=f=2200,lowpass=f=2800,volume=-5dB' },
}
for (const [name, { of, filter }] of Object.entries(SOUNDS)) {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-i', join(from, `${of}.mp3`), '-filter_complex', `aresample=44100,aformat=channel_layouts=mono,highpass=f=60,${filter}`, '-map_metadata', '-1', '-b:a', '64k', join(OUT, `${name}.mp3`)])
  if (r.status) throw new Error(`${name}\n${r.stderr}`)
}
