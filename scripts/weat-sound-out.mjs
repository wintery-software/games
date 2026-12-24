// Where the scripts that cut Weat's sounds write them: each goes by a short name in its script, and by its own in
// public/assets/sounds (weat-sound-names.json; what each is, is in sounds.json there). A sound since replaced by another
// is overwritten by its script: do not run it again for one of those.

import { readFileSync } from 'node:fs'

const NAMES = JSON.parse(readFileSync(new URL('weat-sound-names.json', import.meta.url), 'utf8'))
/** The file of one, or of one of its takes (from 1). */
export function outOf(name, take) {
  if (!NAMES[name]) throw new Error(`${name} is not in the game: weat-sound-names.json`)
  return new URL(`../public/assets/sounds/${NAMES[name]}${take ? `-${take}` : ''}.mp3`, import.meta.url).pathname
}
