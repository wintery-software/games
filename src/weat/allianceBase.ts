// The combat centre of the Resistance Alliance, on the empty ground across from Orlo and in the park before it.

/** The command tent: its north-west corner on whole cells, inside one square of the land, and so wide and so deep (m). */
export const COMMAND_TENT = { x: 464, z: 625, w: 12, d: 14 } as const
/** Its way in: the middle of its east side. Behind it: rooms/sites.ts. */
export const COMMAND_DOOR = { x: COMMAND_TENT.x + COMMAND_TENT.w + 0.6, z: COMMAND_TENT.z + COMMAND_TENT.d / 2 }
