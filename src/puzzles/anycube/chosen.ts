// The Cubico chosen in this browser (skins.ts): kept here, apart from the skins themselves, which the Worker reads too.

import { DEFAULT_SKIN, type Skin, skinById } from './skins'

const KEY = 'games:anycube-skin'

/** The skin last chosen in this browser (whether it is still the player's is for the page to say). */
export function chosenSkin() {
  try {
    return skinById(localStorage.getItem(KEY))
  } catch {
    return DEFAULT_SKIN
  }
}

export function chooseSkin(skin: Skin) {
  try {
    localStorage.setItem(KEY, skin.id)
  } catch {
    // (Not kept: chosen for this visit only.)
  }
}
