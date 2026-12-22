// The world's day, and how far its people and its stones reach: the page and the server go by the same.

/** A day and its night (s). */
export const DAY_S = 540
export const NIGHT_S = 180
export const isNight = (time: number) => time % DAY_S > DAY_S - NIGHT_S

/** How far a player reaches (from their middle), and how near they come to a code stone to open it. */
export const REACH = 6.5
export const OPEN_REACH = 8
/** How far a bomb is thrown, at most; and the height of its way there over the straight line, for each unit of it. */
export const THROW_REACH = 7.5
export const THROW_LIFT = 0.22
/** How far a code stone's rules reach. */
export const RULE_R = 8
