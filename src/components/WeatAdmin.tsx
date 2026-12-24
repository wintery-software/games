import { useEffect, useState } from 'react'
import { cn } from 'cn'

import { askToSignIn, useAccount } from '@/components/account'
import { go, screenOf } from '@/components/nav'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { WeatAdminEconomy } from '@/components/WeatAdminEconomy'
import { WeatAdminGuns } from '@/components/WeatAdminGuns'
import { WeatAdminLuck } from '@/components/WeatAdminLuck'
import { Section } from '@/components/WeatAdminSection'
import { WeatAdminTips } from '@/components/WeatAdminTips'
import { DEV_PANEL_ENABLED } from '@/shared/devTools'
import type { GunEdits } from '@/weat/gunEdits'
import type { EditedTips } from '@/weat/tips'

// Weat's own admin page (/weat/admin/), on a test server only, for its admins (worker/admin.ts): what the game tells and
// holds is edited here, while the dev panel in the game (WeatDev.tsx) has only what is set in passing. One section for
// each thing edited (worker/weatEdits.ts), under its tab: the survival guide's lines, the guns' numbers,
// what all costs (worker/weatEconomy.ts), and the luck there is (worker/weatLuck.ts).

const TABS = ['tips', 'guns', 'prices', 'luck'] as const

/** The game, as it was left for this page (its area too), if it was. */
const toGame = () => {
  const { from } = (history.state ?? {}) as { from?: string }
  go(from && screenOf(new URL(from, location.href).pathname) === '/weat/' ? from : '/weat/')
}

/** The tab the address names (`#guns`). */
const tabNow = () => TABS.find((t) => `#${t}` === location.hash) ?? 'tips'

export default function WeatAdmin() {
  const { user } = useAccount()
  const [tab, setTab] = useState<(typeof TABS)[number]>('tips')
  useEffect(() => {
    if (!DEV_PANEL_ENABLED) go('/')
    setTab(tabNow())
  }, [])
  if (!DEV_PANEL_ENABLED) return null

  return (
    <div className="shadcn dark absolute inset-x-0 top-(--bar) bottom-0 overflow-y-auto overscroll-contain bg-background text-foreground">
      <div className={cn('mx-auto flex flex-col gap-4 px-[max(3vw,16px)] pt-3 pb-[max(24px,env(safe-area-inset-bottom))] landscape-phone:pl-[max(3vw,16px,env(safe-area-inset-left))]', tab === 'guns' ? 'max-w-[88rem]' : 'max-w-3xl')}>
        {user === null && (
          <div className="flex flex-col items-start gap-3">
            <p className="text-muted-foreground">请先登录</p>
            <Button onClick={() => askToSignIn('/weat/admin/', () => {})}>登录</Button>
          </div>
        )}
        {user && (
          <Tabs
            key={user.id}
            value={tab}
            onValueChange={(to) => {
              setTab(to)
              history.replaceState(history.state, '', `#${to}`)
            }}
          >
            <div className="flex items-center justify-between gap-3">
              <TabsList>
                <TabsTrigger value="tips" className="px-3">
                  提示文案
                </TabsTrigger>
                <TabsTrigger value="guns" className="px-3">
                  枪械
                </TabsTrigger>
                <TabsTrigger value="prices" className="px-3">
                  价格
                </TabsTrigger>
                <TabsTrigger value="luck" className="px-3">
                  运气
                </TabsTrigger>
              </TabsList>
              <Button variant="outline" onClick={toGame}>
                返回游戏
              </Button>
            </div>
            {/* (Kept as the other is looked at: what is typed there and not kept yet stays.) */}
            <TabsContent value="tips" keepMounted>
              <Section<EditedTips> what="tips">{(kept, onStale) => <WeatAdminTips {...{ kept, onStale }} />}</Section>
            </TabsContent>
            <TabsContent value="guns" keepMounted>
              <Section<GunEdits> what="guns">{(kept, onStale) => <WeatAdminGuns {...{ kept, onStale }} isOpen={tab === 'guns'} />}</Section>
            </TabsContent>
            <TabsContent value="prices" keepMounted>
              <WeatAdminEconomy />
            </TabsContent>
            <TabsContent value="luck" keepMounted>
              <WeatAdminLuck />
            </TabsContent>
          </Tabs>
        )}
      </div>
    </div>
  )
}
