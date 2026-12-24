import { useLayoutEffect } from 'react'

import { holdPointer, layPointers, watchDisabled } from '@/weat/pointers'

/** Weat's own pointers (weat/pointers.ts) on this page, over all that has the class `weat`: whatever gives an element that class calls this, or the browser has no pictures for them and shows its own arrow. */
export function useWeatPointers() {
  useLayoutEffect(() => {
    layPointers(document.documentElement)
    const unwatch = watchDisabled()
    return () => {
      unwatch()
      holdPointer(null)
    }
  }, [])
}
