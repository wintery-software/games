// Eight-ball's online rooms (worker/billiards.ts).

import { onlineGame } from '@/shared/online'

export const eightBallOnline = onlineGame('/api/eight-ball', 'games:eight-ball', 'games:room')
