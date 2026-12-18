// Chips put down or taken back before a deal, on both card tables: each goes the moment it is told, in the air with
// those before it, however fast the taps come. Any other step waits for the one before it to have been seen.

/** Chips on or off a bet: blackjack's circles ('bet', 'unbet'), dou dizhu's 底分 ('bet', either way). */
const onlyChips = (e: { kind: string }) => e.kind === 'bet' || e.kind === 'unbet'

/** Whether `events` go at once: only chips, with nothing but chips still on their way (`playing`) and nothing waiting (`queue`). */
export const atOnce = (events: { kind: string }[], playing: { kind: string } | undefined, queue: unknown[]) => !queue.length && events.every(onlyChips) && (!playing || onlyChips(playing))
