import { useSyncExternalStore } from 'react'

// What a screen keeps in the address, beside which screen it is: `?time=3h`. It is put there in place of what there was,
// so the browser's back leads to the screen before, and all who read it hear of it.

/** What the page of a list is called ends so. */
export const PAGE = '-page'
const CHANGED = 'address'
const subscribe = (heard: () => void) => {
  for (const e of [CHANGED, 'popstate']) addEventListener(e, heard)
  return () => {
    for (const e of [CHANGED, 'popstate']) removeEventListener(e, heard)
  }
}
export const useInAddress = (name: string) => useSyncExternalStore(subscribe, () => new URLSearchParams(location.search).get(name), () => null)
export function addressWith(name: string, value: string | null) {
  const url = new URL(location.href)
  if (value === null) url.searchParams.delete(name)
  else url.searchParams.set(name, value)
  return url.href
}
export function putInAddress(name: string, value: string | null) {
  const to = addressWith(name, value)
  if (to === location.href) return
  history.replaceState(history.state, '', to)
  dispatchEvent(new Event(CHANGED))
}
/** To what `#to` leads to: what the lists there were at is left behind, for the browser's back to come back to. */
export function leaveFor(to: string) {
  const url = new URL(location.href)
  for (const name of [...url.searchParams.keys()]) if (name.endsWith(PAGE)) url.searchParams.delete(name)
  url.hash = to
  history.pushState(history.state, '', url)
  dispatchEvent(new Event(CHANGED))
}
