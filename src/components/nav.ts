
// The site is one page: going from screen to screen changes the address and what is shown, never
// loading a page again (App.tsx shows the screen for the address). Nothing on it is a link: every way
// to another screen is a button that calls `go`.

import { GAMES as FLASH_GAMES, hrefOf, parentOf, SERIES as FLASH_SERIES, seriesHrefOf } from '@/flash/games'
import { ALL_LOCALES, type Locale } from '@/i18n/locales'
import { refreshByItself } from '@/shared/newVersion'

/** The site's own icon. */
export const SITE_ICON = '/favicon.svg'

/**
 * The screens, by path: each one's page title; its name in the top bar (Bar.tsx), if it shows one;
 * the screen its back button goes up to; whether it is a game (no menu glow), and one played signed out too
 * (`canPlaySignedOut`: the Flash games, which keep nothing on the site's side: their sign-in may be skipped); whether it is a menu deeper than the
 * rooms (`isMenu`: a Flash series', with the settings as a room has them); whether it has the whole screen, with a head of its own in place
 * of the bar (`isBare`: AdminShell.tsx); whether it has no back button, its
 * settings menu quitting it instead (`isBackInMenu`); its own icon in the browser's tab (`icon`: the site's, if not said); the languages it is written in, with the shared parts on it (`locales`, i18n/: Chinese alone, if not said); and the page's colour.
 *
 * The colour is the page's own and the browser's round it: on an iPhone, an app on the home screen
 * draws nothing under the status bar, which takes the page's colour (WebKit bug 317153). So it is the
 * colour the screen's picture has at its top edge, and the two meet without a line: a menu's own top
 * (ConsoleMenu.tsx), the top of a game's scene as it is drawn.
 */
export const SCREENS: Record<string, { title: string; name?: string; parent?: string; game?: boolean; canPlaySignedOut?: boolean; isMenu?: boolean; isBackInMenu?: boolean; isBare?: boolean; icon?: string; locales?: readonly Locale[]; color: string }> = {
  '/': { title: 'Games', color: '#040303' },
  '/billiards/': { title: '台球 · Games', name: '台球', parent: '/', color: '#040303' },
  '/cards/': { title: '棋牌 · Games', name: '棋牌', parent: '/', color: '#040303' },
  '/settings/': { title: '设置 · Games', name: '设置', parent: '/', color: '#040303' },
  '/puzzles/': { title: '解谜 · Games', name: '解谜', parent: '/', color: '#040303' },
  '/flash/': { title: 'Flash · Games', name: 'Flash', parent: '/', color: '#040303' },
  // (Its bar holds the two players in the middle instead.)
  '/billiards/eight-ball/': { title: '中式八球 · Games', parent: '/billiards/', game: true, color: '#040303' },
  // The card room's wall.
  '/cards/blackjack/': { title: '21点 · Games', name: '21点', parent: '/cards/', game: true, color: '#040303' },
  '/cards/doudizhu/': { title: '斗地主 · Games', name: '斗地主', parent: '/cards/', game: true, color: '#040303' },
  // 干瞪眼：无限 is the game with skill cards; 干瞪眼, the classic game without them.
  '/cards/gandengyan/': { title: '干瞪眼：无限 · Games', name: '干瞪眼：无限', parent: '/cards/', game: true, color: '#040303' },
  '/cards/gandengyan/classic/': { title: '干瞪眼 · Games', name: '干瞪眼', parent: '/cards/', game: true, color: '#040303' },
  // The admin screen, for the site's admins (Admin.tsx), from the settings.
  '/admin/': { title: '管理后台 · Games', name: '管理后台', parent: '/settings/', color: '#040303' },
  // On the dev server only (CardRoomMenu.tsx).
  '/cards/gandengyan/manager/': { title: '卡牌管理器 · Games', name: '卡牌管理器', parent: '/cards/', color: '#040303' },
  // The world everyone shares (weat/). (Its bar holds the player's state in the middle instead.)
  '/weat/': { title: 'Weat · Games', parent: '/', game: true, isBackInMenu: true, icon: '/icons/weat/icon.png', locales: ALL_LOCALES, color: '#0f1720' },
  // What Weat tells, edited: on a test server only (WeatAdmin.tsx).
  '/weat/admin/': { title: 'Weat 管理员后台 · Games', name: 'Weat 管理员后台', parent: '/admin/', isBare: true, color: '#040303' },
  // The Flash games (flash/games.json), and the series' menus they are in.
  ...Object.fromEntries(FLASH_SERIES.map((s) => [seriesHrefOf(s), { title: `${s.name} · Games`, name: s.name, parent: '/flash/', isMenu: true, color: '#040303' }])),
  ...Object.fromEntries(FLASH_GAMES.map((g) => [hrefOf(g), { title: `${g.name} · Games`, name: g.name, parent: parentOf(g), game: true, canPlaySignedOut: true, color: '#000000' }])),
  // (Their bars hold the level in the middle instead.)
  '/puzzles/anycube/mirage/': { title: 'Anycube Mirage · Games', parent: '/puzzles/', game: true, color: '#040303' },
  '/puzzles/anycube/': { title: 'Anycube · Games', parent: '/puzzles/', game: true, color: '#040303' },
  // A level made from a seed, here.
  '/puzzles/anycube/random/': { title: '随机世界线 · Games', parent: '/puzzles/', game: true, color: '#040303' },
  // Anycube's workshop: the levels players publish, the editor, and one of them played.
  '/puzzles/anycube/workshop/': { title: '创意工坊 · Games', parent: '/puzzles/', game: true, color: '#040303' },
  '/puzzles/anycube/workshop/edit/': { title: '关卡编辑器 · Games', parent: '/puzzles/anycube/workshop/', game: true, color: '#040303' },
  '/puzzles/anycube/workshop/play/': { title: '创意工坊 · Games', parent: '/puzzles/anycube/workshop/', game: true, color: '#040303' },
  // (A draft tried from the editor: back to it.)
  '/puzzles/anycube/workshop/edit/play/': { title: '关卡编辑器 · Games', parent: '/puzzles/anycube/workshop/edit/', game: true, color: '#040303' },
  // (A draft about to be published, its ways played over: back to it.)
  '/puzzles/anycube/workshop/edit/publish/': { title: '关卡编辑器 · Games', parent: '/puzzles/anycube/workshop/edit/', game: true, color: '#040303' },
}

/** Whether the screen at `path` is a game played signed out too (its sign-in may be skipped). */
export const canPlaySignedOut = (path: string) => !!SCREENS[path]?.canPlaySignedOut

/** The screen's path for a path written with or without its last slash, or null if it is none of the site's. */
export function screenOf(path: string) {
  const p = path.endsWith('/') ? path : `${path}/`
  return p in SCREENS ? p : null
}

/**
 * The black a launch puts over the screen (launch.ts): the change waits under it until `done`, and
 * until the new screen's scene has drawn, then `lift` takes it away.
 */
export type Cover = { done: Promise<void>; lift: () => void }

type Change = { url: string; cover?: Cover }

const listeners = new Set<(c: Change) => void>()

/** Hears every change of screen asked for (App). */
export function onGo(fn: (c: Change) => void) {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

/** A screen that is not to be left just now: where to stay, and what to ask instead. */
export type Hold = { stay: string; ask: () => void }

let hold: (() => Hold | null) | null = null

/** The screen in front holds its place while `fn` says so (a round being played); undone by what it returns. */
export function holdScreen(fn: () => Hold | null) {
  hold = fn
  return () => {
    if (hold === fn) hold = null
  }
}

/** Whether the screen in front holds its place now, and how (asked before going, and by App on the browser's own step back). */
export const held = () => hold?.() ?? null

/**
 * Goes to `href`, one of the site's screens: App puts it in place, and the address follows it in the
 * browser's history. The browser never loads a page for it; anything that is not a screen is not gone to.
 */
export function go(href: string, cover?: Cover) {
  const url = new URL(href, location.href)
  const path = url.origin === location.origin ? screenOf(url.pathname) : null
  if (!path || !listeners.size) {
    cover?.lift()
    return
  }
  const to = path + url.search
  const here = location.pathname + location.search
  if (!cover && to === here) return
  const h = held()
  if (h) {
    cover?.lift()
    h.ask()
    return
  }
  // To a menu, or from one, with a new version of the site about: the browser loads it, all of it new.
  const from = screenOf(location.pathname)
  if (!(from && SCREENS[from].game && SCREENS[path].game) && refreshByItself({ to: to + url.hash, leave: () => cover?.done })) return
  // Back to the screen just before this one (a back button): the browser's own step back, so that
  // its back button does not then lead into the screen just left.
  if (!cover && (history.state as Entry | null)?.from === to) {
    history.back()
    return
  }
  history.pushState({ from: here } satisfies Entry, '', to + url.hash)
  for (const fn of listeners) fn({ url: to, cover })
}

/** What the site keeps in each of its history entries: the screen it was opened from. */
type Entry = { from: string }
