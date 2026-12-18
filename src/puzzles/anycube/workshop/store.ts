// The levels made in the workshop, kept in this browser, newest first.

import { type Draft, MAX_HEIGHT, MAX_SIZE, newDraft, worldIndex } from './draft'

const KEY = 'games:anycube-workshop'

/** Whether `d` is a draft as kept (anything else kept under the key is let go). */
function isDraft(d: unknown): d is Draft {
  const o = d as Draft
  return (
    !!o &&
    typeof o.id === 'string' &&
    typeof o.name === 'string' &&
    Number.isInteger(o.w) &&
    Number.isInteger(o.d) &&
    o.w >= 1 &&
    o.d >= 1 &&
    o.w <= MAX_SIZE &&
    o.d <= MAX_SIZE &&
    Array.isArray(o.cells) &&
    o.cells.length === o.w * o.d &&
    o.cells.every((c) => Number.isInteger(c?.h) && c.h >= -1 && c.h <= MAX_HEIGHT && typeof c.t === 'string')
  )
}

export function loadDrafts(): Draft[] {
  try {
    const all = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown[]
    return all.filter(isDraft).map((d) => ({ ...d, world: worldIndex(d.world) }))
  } catch {
    return []
  }
}

function keep(all: Draft[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(all))
  } catch {}
  return all
}

/** `d` kept (in place of the one of its id), at the top. */
export function saveDraft(d: Draft) {
  return keep([d, ...loadDrafts().filter((o) => o.id !== d.id)])
}

export function deleteDraft(id: string) {
  return keep(loadDrafts().filter((o) => o.id !== id))
}

/** A new draft, named after how many there are. */
export function createDraft(name: (n: number) => string) {
  const id = crypto.randomUUID()
  const d = newDraft(id, name(loadDrafts().length + 1))
  saveDraft(d)
  return d
}
