import { useEffect, useState } from 'react'

import { useAccount } from '@/components/account'

/** Whether the account signed in is an admin (worker/admin.ts): asked when it signs in. */
export function useIsAdmin() {
  const id = useAccount().user?.id
  const [isAdmin, setAdmin] = useState(false)
  useEffect(() => {
    setAdmin(false)
    if (!id) return
    let live = true
    void fetch('/api/admin', { cache: 'no-store' })
      .then((r) => (r.ok ? (r.json() as Promise<{ isAdmin: boolean }>) : null))
      .then((me) => live && setAdmin(!!me?.isAdmin))
      .catch(() => {})
    return () => {
      live = false
    }
  }, [id])
  return isAdmin
}
