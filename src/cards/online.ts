// The page's end of the card room's online tables, blackjack's and dou dizhu's: making one, and going back to the one this player sits at.


/** The table this player last sat at, so the online game can take them back to it. */
export const lastTable = {
  get: () => localStorage.getItem('games:table'),
  set: (code: string) => localStorage.setItem('games:table', code),
  clear: () => localStorage.removeItem('games:table'),
}

/** The table this player still has a seat at, if any. */
export async function tableToGoBackTo(): Promise<string | null> {
  const code = lastTable.get()
  if (!code) return null
  try {
    const res = await fetch(`/api/tables/${code}`)
    if (res.ok && ((await res.json()) as { back: boolean }).back) return code
  } catch {
    return null
  }
  lastTable.clear()
  return null
}

export async function createTable(): Promise<string> {
  const res = await fetch('/api/tables', { method: 'POST' })
  if (!res.ok) throw new Error(`table: ${res.status}`)
  return ((await res.json()) as { code: string }).code
}

/** A seat's name at the table: numbered as the cards go round, from the dealer's left. */
export const seatName = (s: number) => `${7 - s} 号位`

// Dou dizhu's (worker/doudizhu.ts).

const KEY = 'games:doudizhu'

/** The table this player last sat at. */
export const lastDdz = {
  get: () => localStorage.getItem(KEY),
  set: (code: string) => localStorage.setItem(KEY, code),
  clear: () => localStorage.removeItem(KEY),
}

/** The table this player still has a seat at, if any. */
export async function ddzToGoBackTo(): Promise<string | null> {
  const code = lastDdz.get()
  if (!code) return null
  try {
    const res = await fetch(`/api/doudizhu/${code}`)
    if (res.ok && ((await res.json()) as { back: boolean }).back) return code
  } catch {
    return null
  }
  lastDdz.clear()
  return null
}

export async function createDdz(): Promise<string> {
  const res = await fetch('/api/doudizhu', { method: 'POST' })
  if (!res.ok) throw new Error(`table: ${res.status}`)
  return ((await res.json()) as { code: string }).code
}
