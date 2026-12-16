import { measure } from './balance'

// Robot play for the card builder's measures (balance.ts), off the page's thread: a size of table at a time,
// each answered as it is done.

self.onmessage = (e: MessageEvent<{ size: number; deals: number; seed: number }>) => {
  const { size, deals, seed } = e.data
  self.postMessage({ size, measures: measure(size, deals, seed) })
}
