// What each business and maker is called in the game: a little other than its real name, so that it is known and no one's
// trade mark is used. All of it is in one list (brands.json), the real name first, which is never shown; the map, the
// signs, the doors and the things themselves take theirs from here. One that is not listed does not compile. Public
// places (the station, the police, streets, parks) keep their own names.

import BRANDS from './brands.json'

export type Brand = keyof typeof BRANDS
export const nameOf = (real: Brand): string => BRANDS[real]
/** That of a business as the land's map has it; none: it is not listed. */
export const nameIfListed = (real: string): string | null => (Object.hasOwn(BRANDS, real) ? nameOf(real as Brand) : null)
