// Random numbers that come out the same for the same seed.

/** For looks (textures, scatter) and dealing: Park–Miller, in [0, 1). */
export function seeded(seed: number) {
  let s = Math.floor(Math.abs(seed)) % 2147483646 || 1
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646
}

/** For racked balls: mulberry32, in [0, 1). A position's seed must keep giving the same rack, so this never changes. */
export function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
