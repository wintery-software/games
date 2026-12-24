import '@/components/pageErrors'
import { lazy, Suspense, useEffect, useRef, useState, type ComponentType } from 'react'
import { flushSync } from 'react-dom'

import { cancelSignIn, loadAccount, skipSignIn, useAccount } from '@/components/account'
import { artReady } from '@/components/art'
import { Front, loadSearch, TopBar } from '@/components/Bar'
import BilliardsMenu from '@/components/BilliardsMenu'
import CardRoomMenu from '@/components/CardRoomMenu'
import PuzzlesMenu from '@/components/PuzzlesMenu'
import FlashMenu, { flashSeriesScreen } from '@/components/FlashMenu'
import Console from '@/components/Console'
import { canPlaySignedOut, go, held, onGo, screenOf, SCREENS, SITE_ICON, type Cover } from '@/components/nav'
import { useNarrow } from '@/components/layout'
import NewVersion from '@/components/NewVersion'
import { preloadAll } from '@/components/preload'
import { GAMES as FLASH_GAMES, hrefOf, SERIES as FLASH_SERIES, seriesHrefOf } from '@/flash/games'
import { Scenes, SceneSet, type SceneWish } from '@/components/Scenes'
import Settings from '@/components/Settings'
import SignIn from '@/components/SignIn'
import { uiSound } from '@/components/uiSound'
import WorldLineToaster from '@/components/WorldLineToaster'
import { offerLocales, useLocale } from '@/i18n'
import { booted, fontsReady } from '@/layouts/boot'
import { watchVersion } from '@/shared/newVersion'

// Every page of the site is this: the screen for the address, changed in place when the address
// changes (nav.ts), so the page is loaded once and its sound, code and shaders stay.
//
// A launch (launch.ts) puts black over the screen; the new screen is made under it, out of sight,
// and comes up once its scene has drawn (a game's: the menus' scenes are always there, Scenes.tsx).
// Other changes (back, the browser's buttons) are at once. A menu, once made, is kept out of sight
// when left, and comes back as it was; a game is ended when left.
//
// Every game is played signed in (account.ts); the menus are open to anyone. A game opened signed
// out asks to sign in first (launch.ts); one gone to by its address is not made till then, and
// giving up the sign-in goes back to its menu. A game played signed out too (the Flash games) may
// skip the sign-in instead.
//
// The page opens under a loading screen (Layout.astro), lifted once the first screen is whole: its
// scenes drawn (a menu's are all the menus' scenes, Scenes.tsx) and its fonts in. Then everything
// else is fetched behind it (preload.ts).

const GAMES = {
  '/billiards/eight-ball/': () => import('@/components/EightBall'),
  '/cards/blackjack/': () => import('@/components/Blackjack'),
  '/cards/doudizhu/': () => import('@/components/Doudizhu'),
  '/puzzles/anycube/mirage/': () => import('@/components/AnycubeMirage'),
  '/puzzles/anycube/': () => import('@/components/Anycube'),
  '/puzzles/anycube/random/': () => import('@/components/AnycubeRandom'),
  '/cards/gandengyan/': () => import('@/components/Gandengyan'),
  '/cards/gandengyan/classic/': () => import('@/components/GandengyanClassic'),
  '/weat/': () => import('@/components/Weat'),
  '/puzzles/anycube/workshop/': () => import('@/components/AnycubeWorkshop'),
  '/puzzles/anycube/workshop/edit/': () => import('@/components/AnycubeWorkshopEditor'),
  '/puzzles/anycube/workshop/play/': () => import('@/components/AnycubeWorkshopPlay'),
  '/puzzles/anycube/workshop/edit/play/': () => import('@/components/AnycubeWorkshopPlay'),
  '/puzzles/anycube/workshop/edit/publish/': () => import('@/components/AnycubeWorkshopPublish'),
  ...Object.fromEntries(FLASH_GAMES.map((g) => [hrefOf(g), () => import('@/components/Flash').then((m) => m.flashScreen(g.id))])),
}

const VIEWS: Record<string, ComponentType> = {
  '/': Console,
  '/billiards/': BilliardsMenu,
  '/cards/': CardRoomMenu,
  '/settings/': Settings,
  '/puzzles/': PuzzlesMenu,
  '/flash/': FlashMenu,
  ...Object.fromEntries(FLASH_SERIES.map((s) => [seriesHrefOf(s), flashSeriesScreen(s.id).default])),
  '/billiards/eight-ball/': lazy(GAMES['/billiards/eight-ball/']),
  '/cards/blackjack/': lazy(GAMES['/cards/blackjack/']),
  '/cards/doudizhu/': lazy(GAMES['/cards/doudizhu/']),
  '/puzzles/anycube/mirage/': lazy(GAMES['/puzzles/anycube/mirage/']),
  '/puzzles/anycube/': lazy(GAMES['/puzzles/anycube/']),
  '/puzzles/anycube/random/': lazy(GAMES['/puzzles/anycube/random/']),
  '/cards/gandengyan/': lazy(GAMES['/cards/gandengyan/']),
  '/cards/gandengyan/classic/': lazy(GAMES['/cards/gandengyan/classic/']),
  '/cards/gandengyan/manager/': lazy(() => import('@/components/CardManager')),
  '/weat/': lazy(GAMES['/weat/']),
  '/admin/': lazy(() => import('@/components/Admin')),
  '/weat/admin/': lazy(() => import('@/components/WeatAdmin')),
  '/puzzles/anycube/workshop/': lazy(GAMES['/puzzles/anycube/workshop/']),
  '/puzzles/anycube/workshop/edit/': lazy(GAMES['/puzzles/anycube/workshop/edit/']),
  '/puzzles/anycube/workshop/play/': lazy(GAMES['/puzzles/anycube/workshop/play/']),
  '/puzzles/anycube/workshop/edit/play/': lazy(GAMES['/puzzles/anycube/workshop/edit/play/']),
  '/puzzles/anycube/workshop/edit/publish/': lazy(GAMES['/puzzles/anycube/workshop/edit/publish/']),
  ...Object.fromEntries(FLASH_GAMES.map((g) => [hrefOf(g), lazy(() => import('@/components/Flash').then((m) => m.flashScreen(g.id)))])),
}

type Shown = { key: number; url: string; cover?: Cover }

/** The entrances a screen plays as it comes up (global.css): a menu's slide in takes their place. */
const ENTRANCES = new Set(['rise', 'tile-name', 'bar-in'])

const pathOf = (url: string) => url.split('?')[0]

/** The page around the screen: its title, icon and colour, and the menus' glow under a menu (as Layout.astro first draws it). */
function dress(path: string) {
  const { title, game = false, icon = SITE_ICON, color } = SCREENS[path]
  document.title = title
  document.querySelector('link[rel=icon]')?.setAttribute('href', icon)
  document.documentElement.style.backgroundColor = color
  for (const c of ['bg-slate-50', 'text-slate-900', 'dark:bg-[#040303]', 'dark:text-slate-100']) document.body.classList.toggle(c, !game)
  document.body.classList.toggle('text-slate-100', game)
  const glow = document.querySelector<HTMLElement>('.ambient')
  if (glow) glow.style.display = game ? 'none' : ''
  for (const m of document.querySelectorAll('meta[name=theme-color]')) m.setAttribute('content', color)
}

/** The screens for tools, not players: they are not told of a new version. */
const TOOLS = ['/admin/', '/weat/admin/', '/cards/gandengyan/manager/']

let keys = 0

export default function App({ path }: { path: string }) {
  const [front, setFront] = useState<Shown>({ key: 0, url: path })
  // Each menu's screen, by its path: the one kept (its key), never made again.
  const menus = useRef(new Map<string, number>(SCREENS[pathOf(path)].game ? [] : [[pathOf(path), 0]]))
  // The screen being made under a launch's black.
  const [next, setNext] = useState<Shown | null>(null)
  const isNarrow = useNarrow()
  // The games are made only in the browser.
  const [client, setClient] = useState(false)
  const boxes = useRef(new Map<number, HTMLDivElement>())
  // The scene the menu in front wants behind it (Scenes.tsx).
  const [wish, setWish] = useState<SceneWish>(null)
  // The menus' scenes: made with the page under a menu, after it is up under a game.
  const [scenesOn, setScenesOn] = useState(!SCREENS[pathOf(path)].game)
  const scenesDrawn = useRef<() => void>(() => {})
  const { user, google, dev, asking, isSkipped } = useAccount()
  // In another language, all of it is drawn again (i18n/).
  useLocale()
  const now = useRef({ front, next })
  now.current = { front, next }

  useEffect(() => {
    offerLocales(SCREENS[pathOf(path)].locales)
    setClient(true)
    const change = (url: string, cover?: Cover) => {
      offerLocales(SCREENS[pathOf(url)].locales)
      // A launch under way gives way to whatever comes after it.
      now.current.next?.cover?.lift()
      // A menu's kept screen, or a new one for a game.
      const p = pathOf(url)
      let key = menus.current.get(p)
      if (key === undefined) {
        key = ++keys
        if (!SCREENS[p].game) menus.current.set(p, key)
      }
      const shown = { key, url, cover }
      if (cover) return setNext(shown)
      const from = pathOf(now.current.front.url)
      const to = pathOf(url)
      const back = to !== from && from.startsWith(to)
      if (back) uiSound('back')
      const swap = () => {
        setNext(null)
        setFront(shown)
      }
      // One menu to another: the screen slides across (global.css), the way it goes.
      if (to !== from && !SCREENS[from].game && !SCREENS[to].game && document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches && !document.hidden) {
        document.documentElement.dataset.nav = back ? 'back' : 'forward'
        // The new screen's glass still pictures what was behind it when it was put away: it pictures
        // the page again (the engine redraws on a resize) before the new screen is taken for the slide.
        const t = document.startViewTransition(async () => {
          flushSync(swap)
          // The slide is the screen's coming in: the bar's title and a new menu's own entrances
          // (global.css) are over at once, or they would fade it in a second time under the slide.
          for (const a of document.getAnimations()) if (a instanceof CSSAnimation && ENTRANCES.has(a.animationName)) a.finish()
          dispatchEvent(new Event('resize'))
          await new Promise<void>((r) => {
            requestAnimationFrame(() => requestAnimationFrame(() => r()))
            window.setTimeout(r, 100)
          })
        })
        void t.finished.finally(() => delete document.documentElement.dataset.nav)
        // A press, a key or a scroll does not wait for it.
        const skip = () => t.skipTransition()
        for (const e of ['pointerdown', 'keydown', 'wheel']) addEventListener(e, skip, { once: true, capture: true })
        void t.finished.finally(() => {
          for (const e of ['pointerdown', 'keydown', 'wheel']) removeEventListener(e, skip, { capture: true })
        })
      } else swap()
    }
    const off = onGo(({ url, cover }) => change(url, cover))
    // The browser's own back and forward: the screen for the address, or the home screen for one that is none.
    const onPop = () => {
      // A screen holding its place: the step back is undone, and the screen asks instead.
      const h = held()
      if (h) {
        history.pushState({ from: location.pathname + location.search }, '', h.stay)
        return h.ask()
      }
      const p = screenOf(location.pathname)
      if (p) return change(p + location.search)
      history.replaceState(null, '', '/')
      change('/')
    }
    addEventListener('popstate', onPop)
    // The site as an app (public/sw.js); not on the dev server, whose files change under it.
    if (import.meta.env.PROD && 'serviceWorker' in navigator) void navigator.serviceWorker.register('/sw.js').catch(() => {})
    // Up once the first screen is whole (or after a few seconds whatever happens); then the rest, behind it.
    const first = boxes.current.get(0)
    const scene = new Promise<void>((r) => {
      if (scenesOn) return (scenesDrawn.current = r)
      const onReady = (e: Event) => {
        const canvas = (e as CustomEvent<Element | undefined>).detail
        if (canvas && !first?.contains(canvas)) return
        removeEventListener('scene-ready', onReady)
        r()
      }
      addEventListener('scene-ready', onReady)
    })
    const unwatch = watchVersion()
    let live = true
    const t = window.setTimeout(booted, 8000)
    // (Signed out, no game is made to draw: the sign-in dialog is the first screen.)
    void Promise.all([loadAccount().then((a) => (a.user || scenesOn ? scene : undefined)), fontsReady(), artReady()]).then(() => {
      if (!live) return
      booted()
      setScenesOn(true)
      void preloadAll([...Object.values(GAMES), loadSearch])
    })
    return () => {
      live = false
      unwatch()
      off()
      removeEventListener('popstate', onPop)
      clearTimeout(t)
    }
  }, [])

  // The screen under the black comes up once the launch has played and its scene has drawn (or after a few seconds whatever happens).
  useEffect(() => {
    if (!next) return
    const box = boxes.current.get(next.key)
    let drawn!: () => void
    const scene = new Promise<void>((r) => (drawn = r))
    const onReady = (e: Event) => {
      const canvas = (e as CustomEvent<Element | undefined>).detail
      if (!canvas || box?.contains(canvas)) drawn()
    }
    addEventListener('scene-ready', onReady)
    // A menu's scenes are there already.
    if (!SCREENS[pathOf(next.url)].game) drawn()
    const t = window.setTimeout(drawn, 5000)
    let live = true
    void Promise.all([scene, next.cover?.done]).then(() => {
      if (!live || now.current.next !== next) return
      setFront(next)
      setNext(null)
    })
    return () => {
      live = false
      removeEventListener('scene-ready', onReady)
      clearTimeout(t)
    }
  }, [next])

  useEffect(() => {
    dress(pathOf(front.url))
    if (front.key) {
      window.scrollTo(0, 0)
      // The glass pictures the page behind it: a screen made out of sight pictured the one over it then. Every glass, again.
      requestAnimationFrame(() => dispatchEvent(new Event('resize')))
      // The picked tile of a menu (kept as it was), else the first thing to press.
      const box = boxes.current.get(front.key)
      ;(box?.querySelector<HTMLElement>('[data-nav][aria-pressed=true]') ?? box?.querySelector<HTMLElement>('[data-nav]'))?.focus({ preventScroll: true })
    }
    front.cover?.lift()
  }, [front])

  // The kept menus, then the screen in front and the one being made (each once).
  const shown: Shown[] = []
  for (const s of [...[...menus.current].map(([p, key]) => ({ key, url: p })), front, ...(next ? [next] : [])]) {
    const i = shown.findIndex((x) => x.key === s.key)
    if (i === -1) shown.push(s)
    else if (s === front || s === next) shown[i] = s
  }
  const frontPath = pathOf(front.url)
  return (
    <TopBar path={frontPath}>
      {/* The menus' scenes, behind every screen (none plays under a game). */}
      {client && scenesOn && <Scenes shown={SCREENS[frontPath].game ? null : wish} onDrawn={() => scenesDrawn.current()} />}
      {/* A random world line made aside: said on whatever screen is up. */}
      {client && <WorldLineToaster />}
      {/* A new version of the site, said on a menu, in the bar, or where that has no room for it just under it; on a game's screen by GameBase. */}
      {client && !SCREENS[frontPath].game && !TOOLS.includes(frontPath) && <NewVersion when={{ isBusy: () => !!asking, hasLater: false, ...(isNarrow ? { row: 'mt-[calc(var(--bar)-env(safe-area-inset-top,0px)-4px)] pr-2' } : { row: 'mt-[calc(var(--bar)-env(safe-area-inset-top,0px)-48px)]', size: 'lg' }) }} at={0} />}
      <div className="grid">
        {shown.map((s) => {
          const p = pathOf(s.url)
          const View = VIEWS[p]
          const hidden = s.key !== front.key
          // Being made under a launch's black: drawn, out of sight. Kept: not drawn, and its glass out of
          // the page's (content-visibility; it would melt into the glass in front where they meet), but
          // not taken out of the layout either, which would play its entrance again when it comes back.
          const making = next?.key === s.key
          return (
            <div
              key={s.key}
              ref={(el) => {
                if (el) boxes.current.set(s.key, el)
                else boxes.current.delete(s.key)
              }}
              inert={hidden}
              // The screen in front slides when the menu changes (change, above).
              style={hidden ? undefined : { viewTransitionName: 'screen' }}
              // Every screen is one window high: the page never scrolls.
              className={`col-start-1 row-start-1 h-dvh min-w-0 overflow-hidden ${hidden ? 'pointer-events-none opacity-0' : ''} ${hidden && !making ? 'invisible [content-visibility:hidden]' : ''}`}
            >
              <Front.Provider value={!hidden}>
                <SceneSet.Provider value={setWish}>
                {(!SCREENS[p].game || (client && (user || (isSkipped && canPlaySignedOut(p))))) && (
                  <Suspense fallback={null}>
                    <View />
                  </Suspense>
                )}
                </SceneSet.Provider>
              </Front.Provider>
            </div>
          )
        })}
      </div>
      {client && (
        <SignIn
          open={!!asking || (user === null && !!SCREENS[frontPath].game && !(isSkipped && canPlaySignedOut(frontPath)))}
          google={google}
          dev={dev}
          // The address as it is: the first screen's url has only its path, not an invitation's ?table= or ?room=.
          back={asking?.href ?? location.pathname + location.search}
          // The game asked for (or, by its address, in front) played signed out too: its sign-in may be skipped.
          onSkip={canPlaySignedOut(asking ? (screenOf(new URL(asking.href, location.href).pathname) ?? '') : frontPath) ? skipSignIn : undefined}
          onCancel={() => {
            cancelSignIn()
            if (SCREENS[frontPath].game) go(SCREENS[frontPath].parent ?? '/')
          }}
        />
      )}
    </TopBar>
  )
}
