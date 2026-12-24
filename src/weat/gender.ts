// Which gender a player's character is: chosen as they first come into Weat, before they are in the world, and changed
// afterwards only by surgery (medical.ts). It is how they look (personModel.ts) and nothing else: no number goes by it.

export const GENDERS = ['female', 'male'] as const
export type Gender = (typeof GENDERS)[number]
export const GENDER_NAMES: Record<Gender, string> = { female: '女', male: '男' }

export const isGender = (g: unknown): g is Gender => GENDERS.some((one) => one === g)
export const otherGender = (g: Gender): Gender => (g === 'female' ? 'male' : 'female')
