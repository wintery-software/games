// The words of the code stones and their machines (game.ts), for as long as nothing is built (RULES in day.ts): in
// Chinese only, until it is again. (test/i18n.test.ts BUILDING)

export const NOBODY_NAME = '无名氏'
export const SHEEP_NAME = '羊'
export const machineOf = (owner: string) => `${owner}的机器`
export const STOPPED = '（已停止）'
export const tooLong = (most: number) => `代码最多 ${most} 个字符`
export const lacking = (what: string) => `材料不够，还差${what}`
export const tooMany = (most: number) => `每人最多同时有 ${most} 台机器`
export const NO_ROOM = '附近没有足够的空地'
