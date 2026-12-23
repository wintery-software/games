// The clothes a player may wear: how each is named and coloured.

export type Outfit = { name: string }
export const OUTFITS = {
  plain: { name: '便装' },
} satisfies Record<string, Outfit>
export type OutfitId = keyof typeof OUTFITS
