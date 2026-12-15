import { useEffect, useState } from 'react'

/** Whether the screen is touched with a finger (pointer: coarse), kept up to date. */
export function useCoarse() {
  const [coarse, setCoarse] = useState(() => matchMedia('(pointer: coarse)').matches)
  useEffect(() => {
    const q = matchMedia('(pointer: coarse)')
    const on = () => setCoarse(q.matches)
    q.addEventListener('change', on)
    return () => q.removeEventListener('change', on)
  }, [])
  return coarse
}
