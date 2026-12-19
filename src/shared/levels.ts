// The computer players' levels, the same in every game (the pool table's computer, dou dizhu's robots).

export type Level = 'easy' | 'normal' | 'insane' | 'unbeatable'

/** The levels, easiest first. */
export const LEVELS: Level[] = ['easy', 'normal', 'insane', 'unbeatable']

/** As Warcraft III names its computer players, and one more past its hardest. */
export const LEVEL_NAME: Record<Level, string> = { easy: '简单的', normal: '中等难度的', insane: '令人发狂的', unbeatable: '无法战胜的' }
