// A page not left by accident while a game is on: the keys that refresh it do nothing, and before anything else of the
// browser's takes it away (its refresh button, the tab closed, Ctrl+W, which no page may keep from it) the browser asks,
// in its own words. An iPhone's or iPad's never asks (WebKit has no beforeunload there). What the site does itself, a
// refresh for a new version among them, says so first (`leavingPage`), and is not asked about.

/** F5 and Ctrl+R (⌘R), with whatever else is held: Shift runs, and Ctrl picks several of what is in the pack. */
export const isRefreshKey = (e: Pick<KeyboardEvent, 'code' | 'key' | 'ctrlKey' | 'metaKey'>) => e.code === 'F5' || e.key === 'F5' || ((e.ctrlKey || e.metaKey) && (e.code === 'KeyR' || e.key.toLowerCase() === 'r'))

let isLeaving = false
/** The site itself takes the page away now. */
export const leavingPage = () => void (isLeaving = true)
// (Come back to by the browser's back button, just as it was left.)
if (typeof window !== 'undefined') addEventListener('pageshow', (e) => e.persisted && (isLeaving = false))

const onKey = (e: KeyboardEvent) => isRefreshKey(e) && e.preventDefault()
const onLeave = (e: BeforeUnloadEvent) => {
  if (isLeaving) return
  e.preventDefault()
  // (For browsers before 2023, which ask for this alone.)
  e.returnValue = true
}

/** From now on, until what it gives is called. */
export function keepPage() {
  addEventListener('keydown', onKey, true)
  addEventListener('beforeunload', onLeave)
  return () => {
    removeEventListener('keydown', onKey, true)
    removeEventListener('beforeunload', onLeave)
  }
}
