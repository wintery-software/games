import { useEffect, useState } from 'react'

import { useAccount } from '@/components/account'

type Rank = { isAdmin: boolean; isSuper: boolean }
const NONE: Rank = { isAdmin: false, isSuper: false }
/** What the account signed in is among the admins (worker/admin.ts): asked when it signs in. */
export function useRank() {
  const id = useAccount().user?.id
  const [rank, setRank] = useState(NONE)
  useEffect(() => {
    setRank(NONE)
    if (!id) return
    let live = true
    void fetch('/api/admin', { cache: 'no-store' })
      .then((r) => (r.ok ? (r.json() as Promise<Rank>) : null))
      .then((me) => live && setRank({ isAdmin: !!me?.isAdmin, isSuper: !!me?.isSuper }))
      .catch(() => {})
    return () => {
      live = false
    }
  }, [id])
  return rank
}
export const useIsAdmin = () => useRank().isAdmin
