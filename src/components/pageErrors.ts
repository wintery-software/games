// The page's errors that nothing caught are told to the server (worker/errors.ts), on every page (App.tsx): what
// each says and where in the code it was. Only a local server keeps them; the site says it does not, and is told no more.

import { PROBLEM_BYTES_MOST, saidBy } from '@/shared/errors'

/** One met again and again is told of again only when there are so many times more of it. */
const TELL_AGAIN = 10
/** The most different ones told of by a page. */
const KINDS_MOST = 20
/** Not the page's own: a resize that is only late, a script of another site or of the browser's. */
const NOT_OURS = /ResizeObserver loop|^Script error\.?$|-extension:\/\//

type Met = { n: number; told: number }
const met = new Map<string, Met>()
let isKept = true

function tell(e: unknown, message = saidBy(e)) {
  const stack = e instanceof Error ? (e.stack ?? '') : ''
  // (One that is not of a script says nothing of where it was.)
  if (!isKept || NOT_OURS.test(message) || NOT_OURS.test(stack)) return
  const of = met.get(message) ?? { n: 0, told: 0 }
  if (!of.n && met.size >= KINDS_MOST) return
  met.set(message, of)
  if (++of.n < of.told * TELL_AGAIN) return
  const body = JSON.stringify({ place: location.pathname, text: message.slice(0, 2000), stack: stack.slice(0, 6000), n: of.n - of.told })
  of.told = of.n
  if (body.length > PROBLEM_BYTES_MOST) return
  void fetch('/api/errors', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true })
    .then((res) => void (res.status === 404 && (isKept = false)))
    .catch(() => {})
}

if (typeof window !== 'undefined') {
  addEventListener('error', (e) => {
    if (e instanceof ErrorEvent) tell(e.error, e.error instanceof Error ? undefined : e.message)
  })
  addEventListener('unhandledrejection', (e) => tell(e.reason))
}
