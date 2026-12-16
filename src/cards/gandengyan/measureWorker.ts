import { measure } from './balance'

// Robot play for the card builder's measures (balance.ts), off the page's thread: a size of table at a time,
// each answered as it is done, with the size and seed it was asked for.

self.onmessage = (e: MessageEvent<{ size: number; deals: number; seed: number }>) => {
  const { size, deals, seed } = e.data
  self.postMessage({ size, seed, measures: measure(size, deals, seed) })
}
