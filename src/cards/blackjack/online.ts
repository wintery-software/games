// Blackjack's online tables (worker/blackjack.ts).

import { onlineGame } from '@/shared/online'

export const blackjackOnline = onlineGame('/api/blackjack', 'games:blackjack', 'games:table')

/** A seat's name at the table: numbered as the cards go round, from the dealer's left. */
export const seatName = (s: number) => `${7 - s} 号位`
