import { createContext, lazy, Suspense, useContext, useEffect, useState } from 'react'
import { ArrowLeft, Banknote, CarFront, ChartNoAxesCombined, Clover, Crosshair, Gauge, Goal, History, LayoutDashboard, MapPinned, MessageSquareQuote, Package, Palette, ShieldCheck, SquareFunction, Store, TrendingUp, Users, Video } from 'lucide-react'

import { askToSignIn, useAccount } from '@/components/account'
import { type AdminGroup, type AdminPage, AdminShell, type AdminWay } from '@/components/AdminShell'
import { ReasonAsked } from '@/components/AuditReason'
import { useForcedLook } from '@/components/look'
import { go, screenOf } from '@/components/nav'
import { Button } from '@/components/ui/button'
import { WeatAdminAlliance } from '@/components/WeatAdminAlliance'
import { AssetsAsked, AssetsContext, readyIn, useAssets } from '@/components/WeatAdminAssets'
import { WeatAdminCamera } from '@/components/WeatAdminCamera'
import { WeatAdminCars } from '@/components/WeatAdminCars'
import { ShopName, WeatAdminData, WithDraft } from '@/components/WeatAdminDraft'
import { WeatAdminGoods } from '@/components/WeatAdminGoods'
import { WeatAdminGuns } from '@/components/WeatAdminGuns'
import { WeatAdminAssets } from '@/components/WeatAdminLibrary'
import { WeatAdminLog } from '@/components/WeatAdminLog'
import { WeatAdminLuck } from '@/components/WeatAdminLuck'
import { WeatAdminMap } from '@/components/WeatAdminMap'
import { WeatAdminMarket } from '@/components/WeatAdminMarket'
import { WeatAdminOverview } from '@/components/WeatAdminOverview'
import { WeatAdminPerformance } from '@/components/WeatAdminPerformance'
import { WeatAdminPriceRates } from '@/components/WeatAdminPriceRates'
import { WeatAdminRates } from '@/components/WeatAdminRates'
import { Section } from '@/components/WeatAdminSection'
import { WeatAdminShops } from '@/components/WeatAdminShops'
import { WeatAdminTips } from '@/components/WeatAdminTips'
import { type Translating, useTranslation } from '@/components/WeatAdminTranslation'
import { WeatAdminUsers } from '@/components/WeatAdminUsers'
import { useRank } from '@/components/useIsAdmin'
import { DEV_PANEL_ENABLED } from '@/shared/devTools'
import type { CarNameEdits } from '@/weat/carNames'
import type { GunEdits } from '@/weat/gunEdits'
import type { NumberEdits } from '@/weat/numbers'
import type { EditedTips } from '@/weat/tips'

// Weat's own admin page (/weat/admin/), for its admins (worker/admin.ts). On the site it has but one page, how the server
// does (worker/weatPerformance.ts); on a test server all: what the game tells and holds is edited here, while the dev panel in the game (WeatDev.tsx) has only what is set in passing. A page of the shell
// (AdminShell.tsx) for each thing: how the world is, the shops and what all costs (worker/weatShops.ts, weatEconomy.ts), the
// guns' numbers, those the game's functions go by (WeatAdminFunctions.tsx) and the survival guide's lines (worker/weatEdits.ts), the luck there is (worker/weatLuck.ts), the map's buildings (worker/weatChecks.ts), what the cars are called (worker/weatCars.ts), how far the
// alliance's goals are (worker/weatAlliance.ts), what is to be made anew by hand (worker/weatAssets.ts), and what was done; and, for the super admin, the players (worker/weatUsers.ts).

/** The game, as it was left for this page (its area too), if it was. */
const toGame = () => {
  const { from } = (history.state ?? {}) as { from?: string }
  go(from && screenOf(new URL(from, location.href).pathname) === '/weat/' ? from : '/weat/')
}

const OVERVIEW: AdminPage = { id: 'overview', name: '概览', icon: LayoutDashboard, isWide: true, View: WeatAdminOverview }
/** (The super admin's only.) */
const USERS: AdminPage = { id: 'users', name: '用户', icon: Users, isWide: true, nameOf: () => '详情', View: WeatAdminUsers }
const ECONOMY: readonly AdminPage[] = [
  { id: 'shops', name: '商家', icon: Store, isWide: true, nameOf: (id) => <ShopName id={id} />, View: WeatAdminShops },
  { id: 'goods', name: '商品价格', icon: Package, isWide: true, View: WeatAdminGoods },
  { id: 'price-rates', name: '物价系数', icon: TrendingUp, isWide: true, View: WeatAdminPriceRates },
  { id: 'rates', name: '报酬与费用', icon: Banknote, isWide: true, View: WeatAdminRates },
  { id: 'market', name: '实际物价', icon: ChartNoAxesCombined, isWide: true, View: WeatAdminMarket },
]
const Guns = ({ isOpen }: { isOpen: boolean }) => <Section<GunEdits> what="guns">{(kept, onStale) => <WeatAdminGuns {...{ kept, onStale, isOpen }} />}</Section>
const Cars = () => <Section<CarNameEdits> what="cars">{(kept, onStale) => <WeatAdminCars {...{ kept, onStale }} />}</Section>
/** (With all of the game's code.) */
const functionsPage = () => import('@/components/WeatAdminFunctions')
const WeatAdminFunctions = lazy(async () => ({ default: (await functionsPage()).WeatAdminFunctions }))
const FunctionName = lazy(async () => ({ default: (await functionsPage()).FunctionName }))
const Functions = ({ at }: { at: string | null }) => (
  <Section<NumberEdits> what="functions">
    {(kept, onStale) => (
      // (The prices' go by the economy, once it has come.)
      <WithDraft>
        {() => (
          <Suspense>
            <WeatAdminFunctions {...{ kept, onStale, at }} />
          </Suspense>
        )}
      </WithDraft>
    )}
  </Section>
)
/** The translating of the tips goes on whichever page is shown. */
const TranslatingNow = createContext<Translating | null>(null)
function Tips() {
  const translating = useContext(TranslatingNow)!
  return <Section<EditedTips> what="tips">{(kept, onStale) => <WeatAdminTips {...{ kept, onStale, translating }} />}</Section>
}
/** `untranslated`: so many of the tips wait to be translated. `ready`: so many assets await an admin's word. */
const contentOf = (untranslated: number, ready: number): readonly AdminPage[] => [
  { id: 'alliance', name: '联盟目标', icon: Goal, isWide: true, View: WeatAdminAlliance },
  { id: 'guns', name: '武器', icon: Crosshair, isWide: true, View: Guns },
  { id: 'cars', name: '车辆', icon: CarFront, isWide: true, View: Cars },
  {
    id: 'functions',
    name: '函数',
    icon: SquareFunction,
    isWide: true,
    nameOf: (id) => (
      <Suspense>
        <FunctionName id={id} />
      </Suspense>
    ),
    View: Functions,
  },
  { id: 'tips', name: '提示与牢骚', icon: MessageSquareQuote, isWide: true, badge: untranslated > 0 && <span aria-label={`待翻译 ${untranslated} 条`}>{untranslated}</span>, View: Tips },
  { id: 'luck', name: '运气', icon: Clover, isWide: true, View: WeatAdminLuck },
  { id: 'camera', name: '镜头', icon: Video, isWide: true, View: WeatAdminCamera },
  { id: 'map', name: '地图建筑', icon: MapPinned, isWide: true, View: WeatAdminMap },
  { id: 'assets', name: '素材管理', icon: Palette, isWide: true, badge: ready > 0 && <span aria-label={`待确认 ${ready} 项`}>{ready}</span>, View: WeatAdminAssets },
]
const PERFORMANCE: AdminPage = { id: 'performance', name: '性能', icon: Gauge, isWide: true, View: WeatAdminPerformance }
const LOG: AdminPage = { id: 'log', name: '审计日志', icon: History, isWide: true, View: WeatAdminLog }
const groupsOf = (untranslated: number, ready: number, isSuper: boolean): readonly AdminGroup[] => [
  { name: 'Weat', pages: isSuper ? [OVERVIEW, USERS] : [OVERVIEW] },
  { name: '经济', pages: ECONOMY },
  { name: '内容', pages: contentOf(untranslated, ready) },
  { name: '系统', pages: [PERFORMANCE, LOG] },
]
const ON_SITE: readonly AdminGroup[] = [{ name: '系统', pages: [PERFORMANCE] }]
const WAYS: readonly AdminWay[] = [
  { name: '网站管理员后台', icon: ShieldCheck, onGo: () => go('/admin/') },
  { name: '返回游戏', icon: ArrowLeft, onGo: toGame },
]

export default function WeatAdmin() {
  const { user } = useAccount()
  const { isSuper } = useRank()
  const [isHere, setIsHere] = useState(false)
  const translating = useTranslation(DEV_PANEL_ENABLED && !!user)
  const assets = useAssets(DEV_PANEL_ENABLED && !!user)
  // (What it shows of the game is as the game is plain; and so are its own popovers.)
  useForcedLook('plain')
  useEffect(() => setIsHere(true), [])
  if (!isHere) return null
  if (user === null)
    return (
      <div className="shadcn dark absolute inset-0 flex flex-col items-center justify-center gap-4 bg-background text-foreground">
        <p className="text-muted-foreground">请先登录</p>
        <Button onClick={() => askToSignIn('/weat/admin/', () => {})}>登录</Button>
        <Button variant="ghost" onClick={toGame}>
          返回游戏
        </Button>
      </div>
    )
  if (!DEV_PANEL_ENABLED) return user && <AdminShell key={user.id} name="Weat 管理员后台" groups={ON_SITE} ways={WAYS} first="performance" />
  return (
    user && (
      <WeatAdminData key={user.id}>
        <TranslatingNow.Provider value={translating}>
          <AssetsContext.Provider value={assets}>
            <AdminShell name="Weat 管理员后台" groups={groupsOf(translating.now?.waiting.length ?? 0, readyIn(assets), isSuper)} ways={WAYS} first="overview" aliases={{ prices: 'shops' }} />
            <AssetsAsked />
            <ReasonAsked />
          </AssetsContext.Provider>
        </TranslatingNow.Provider>
      </WeatAdminData>
    )
  )
}
