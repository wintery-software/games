// How a skill card looks as it acts on the table: one of a few effect kinds, its colour and its strength, and a
// line of storyboard for the room (room.ts) to stage. A card names its look as data (skills.ts); the room plays a
// kind for every card that names it, and moves the cards the step moves (by its verb) through the effect, from
// where they were to where they end up, in one unbroken motion. A new look is a new kind here, never a card's own code.

/**
 * - tornado: a whirlwind rises at the table's centre, takes up what the step moves, turns it round and lets it go where it goes.
 * - frost: a ring of ice bursts from the source and runs to the target, frosting it; the frost stays while the effect lasts.
 * - fire: flames, embers and falling fire; what burns turns to ash.
 * - lightning: a crackling bolt or a shock wave from the source to each target.
 * - shadow: smoke and a dark hand that lifts what it carries and draws it along.
 * - light: a beam, a pane, a shield or a crack of hard white light.
 * - curse: a sigil of the curse's colour flares under the target, mist and chains rising from it.
 * - time: a clock face and glyphs that wheel round the table, and fold into a ring as the rule starts.
 * - paradox: a book opens, riffles to its last page, shuts and falls in on itself into a star, which flies to where the page
 *   tells the rule, and makes it there as it lands; more rules than one, a star for each, one after another.
 */
export type VfxKind = 'tornado' | 'frost' | 'fire' | 'lightning' | 'shadow' | 'light' | 'curse' | 'time' | 'paradox'

export type Vfx = {
  kind: VfxKind
  /** Its main colour. */
  colour: string
  /** How big it is: 1 a touch, 2 a strike, 3 the whole table. */
  power: 1 | 2 | 3
  /** What the room stages, from the card's source to where it lands. */
  story: string
  /** A minion's: it is seen to come up out of its token as its effect goes off, before the effect (summon.ts). */
  summon?: Summon
}

/** The minions that are seen coming up (summon.ts). */
export type Summon = 'abyssLord'
/** How long after it starts to come up a summon's effect starts (ms): as it goes back down into its token. */
export const SUMMON_LEAD_MS: Record<Summon, number> = { abyssLord: 1400 }
