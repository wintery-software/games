// Gan deng yan's online tables (worker/gandengyan.ts): with skill cards, and the classic game's.

import { onlineGame } from '@/shared/online'

export const gandengyanOnline = onlineGame('/api/gandengyan', 'games:gandengyan')
export const gandengyanClassicOnline = onlineGame('/api/gandengyan-classic', 'games:gandengyan-classic')
