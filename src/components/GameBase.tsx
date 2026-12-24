import { type ReactNode, type RefObject, useEffect, useRef, useState } from 'react'
import { cn } from 'cn'
import { ArrowLeft01Icon, LanguageSquareIcon, Logout01Icon, MessageQuestionIcon, Refresh01Icon, Settings01Icon, Share03Icon, UserIcon, VolumeHighIcon } from '@hugeicons/core-free-icons'

import { BarBack, BarEnd, BarMiddle, BarStart } from '@/components/Bar'
import { Icon } from '@/components/Icon'
import { signOut, useAccount } from '@/components/account'
import DevPanel from '@/components/DevPanel'
import { GlassButton, followGlass, GlassDropdownMenu, GlassDropdownMenuContent, GlassDropdownMenuItem, GlassDropdownMenuTrigger, GlassMenu, GlassMenuCheckboxItem, GlassMenuContent, GlassMenuGroup, GlassMenuItem, GlassMenuLabel, GlassMenuSeparator, GlassMenuTrigger, GlassToast, GlassToaster, GlassToastTitle } from '@/components/kit'
import { useLandscapePhone, useNarrow } from '@/components/layout'
import Rename from '@/components/Rename'
import ReportProblem, { type ReportPlace, screenFacts } from '@/components/ReportProblem'
import { watchGame } from '@/components/reportFacts'
import { go, held, SCREENS, screenOf } from '@/components/nav'
import { useInstalled } from '@/components/installed'
import NewVersion, { type RefreshWhen } from '@/components/NewVersion'
import RefreshDialog, { useRefreshPage } from '@/components/RefreshPage'
import SettingsPanel, { type SettingsDeed, type SettingsSection } from '@/components/SettingsPanel'
import { AccountSettings, LanguageSettings, SoundSettings } from '@/components/SettingsRows'
import { share } from '@/components/share'
import { useCoarse } from '@/components/useCoarse'
import { useSettings } from '@/components/useSettings'
import { TILT_ENABLED, useTilt } from '@/components/useTilt'
import { localesNow, t } from '@/i18n'
import { DEV_PANEL_ENABLED } from '@/shared/devTools'
import { renderingTuning } from '@/shared/rendering'
import type { DevConfig } from '@/shared/tunable'


/** Between the game's top row and the status under it (px). */
const STATUS_GAP = 12
/** The row of the new version's button (NewVersion.tsx), with the gap under it (px): the status stands under it. */
const NEW_VERSION_H = 48
/** What a game has to set of the sound, under what every game has. */
const isSound = ({ key }: SettingsSection) => key === 'sound'

/** An online room: its code, and the link that brings another player into it. */
/** A room to share: its code and link; `icon`: on a narrow screen, the share icon alone (to leave the bar's middle room). */
export type Room = { code: string; link: string; icon?: boolean }

/**
 * A thing a game hands GameBase to place, in both its forms, always: as it is laid out on a phone held upright
 * (and on a larger screen), and on a phone held sideways (landscape-phone, layout.ts), where only round 48 px
 * icon buttons fit the columns. GameBase shows the one the screen calls for.
 */
export type Forms = { upright: ReactNode; sideways: ReactNode }

/**
 * The six places a game puts its things in, named as they lie on a phone held upright: three in the top bar and
 * three in the bar at the foot. Held sideways the bars turn into columns, each place to its own: the top bar's
 * into the column at the left (top left → its top, top → its middle, top right → its bottom), the foot's into
 * the column at the right (bottom left → its top, bottom → its middle, bottom right → its bottom).
 */
export type Places = { topLeft?: Forms; top?: Forms; topRight?: Forms; bottomLeft?: Forms; bottom?: Forms; bottomRight?: Forms }

/**
 * A game in progress: a seat held, or a hand, deal, round or match on. The way back then offers to quit it (`quit`:
 * gives up the seat and settles what is in play, then goes back), and, where the game keeps the player's place while
 * they are gone (`away`), to step away for a while.
 */
export type InGame = { quit: () => void; away: boolean }

/**
 * What every game's screen is set in: the game; its status, in toasts, the same in every game (see
 * status.ts), at the top in the middle, just under `statusBelow` (the game's own top row; under the bar
 * without one); and on the dev server the panel (the same for every game), with the settings every game
 * shares first, then the settings and actions the game hands it.
 *
 * In the top bar, the same in every game: the way back (the bar's own with nothing in progress, `inGame`
 * null; else a menu to quit the game, or to step away from it; for a screen with `isBackInMenu`, nav.ts, none: 退出游戏 is in the settings menu); at the end the room's code to share (`room`, while others may still join),
 * then the settings, a menu (or, for a game with many, given as `settings` in place of `menu`, a dialog in two panes, which a game with a menu of its own opens from there, by `settingsOpen`): the player's settings every game shares (`music` for a game that has music),
 * then the game's own items (`menu`), then 遇到问题, a report of a problem met in the game (ReportProblem.tsx), sent
 * with what the page knows then and what the game adds (`report`), and last the account. `onCover` hears a menu open over the game, and close.
 *
 * With a new version of the site, the button that refreshes the page (NewVersion.tsx), where the status is. The page
 * refreshes by itself when the game has nothing on: `refresh` says when; a game that does not say has something on while
 * it holds its screen (`holdScreen`, nav.ts: a hand being played) or would be given up by leaving it.
 *
 * The game's own things go in six places (Places), each in both its forms: in the top bar after the way back
 * (`topLeft`), in its middle (`top`), and before the room's code and the settings (`topRight`); in the bar at
 * the foot, at its left, middle and right (`bottomLeft`, `bottom`, `bottomRight`; a game keeps clear of its
 * height, var(--foot), and may lift it by `footLift` px, over the cards in hand). Held sideways the top bar is
 * the column at the left (Bar.tsx) and the foot the column at the right, the bar's mirrored (var(--end) is
 * where it begins, from the right; global.css), its foot lifted by `footLift` px too. `footAlign` 'end' lines the
 * foot's left and right up with the last row of its middle (a game's buttons), not with the middle of it all;
 * 'under' gives the middle a row of its own, the screen's width, under them, and the right what the left leaves: never
 * more, or all of the foot would be wider than the screen (on a narrow phone what is there goes in more rows).
 */
export default function GameBase({
  dev,
  statusBelow,
  room,
  music = false,
  menu,
  settings: sections,
  deeds,
  settingsNote,
  settingsOpen,
  topLeft,
  top,
  topRight,
  bottomLeft,
  bottom,
  bottomRight,
  footLift = 0,
  footAlign = 'center',
  isFootHidden = false,
  isStatusHidden = false,
  inGame,
  refresh,
  report,
  onCover,
  children,
}: {
  dev?: DevConfig
  statusBelow?: RefObject<HTMLElement | null>
  room?: Room | null
  music?: boolean
  menu?: ReactNode
  /** The game's own settings, by kind: then there is no menu, but all of the settings in one dialog in two panes (SettingsPanel.tsx), with the sound before them (one of the game's by the key `sound` is told under it) and the account after them. */
  settings?: SettingsSection[]
  /** Done from that dialog, before 遇到问题. */
  deeds?: SettingsDeed[]
  /** Told beside that dialog's title. */
  settingsNote?: ReactNode
  /** With `settings`, for a game whose own menu leads to them: whether they are open. The bar has no button for them then. */
  settingsOpen?: { is: boolean; onChange: (is: boolean) => void }
  footLift?: number
  footAlign?: 'center' | 'end' | 'under'
  /** The foot goes out of sight for a while, a scene being played out over the game; it keeps its place. */
  isFootHidden?: boolean
  /** Its words of what happens are not to be seen: a film is shown over the game. */
  isStatusHidden?: boolean
  /** Always given, so no game forgets it: null with nothing in progress. */
  inGame: InGame | null
  refresh?: RefreshWhen
  report?: ReportPlace
  onCover?: (open: boolean) => void
  children: ReactNode
} & Places) {
  const [settings] = useSettings()
  const sideways = useLandscapePhone()
  const { isBackInMenu, parent = '/' } = SCREENS[screenOf(location.pathname) ?? '/'] ?? {}
  const form = (f?: Forms) => (f ? (sideways ? f.sideways : f.upright) : null)
  // The 3D camera leans with the phone, in every game.
  useTilt(TILT_ENABLED && settings.tilt)
  // How smoothly the game draws, how it is played, and the page's errors, for a report of a problem.
  useEffect(watchGame, [])
  const [at, setAt] = useState(16)
  const [isNewVersionShown, setIsNewVersionShown] = useState(false)
  // The bar's foot, var(--bar), and the safe area's, read off an element that stands between them: --bar is a
  // calc(), not a number to parse. The toaster stands below the safe area by itself, so it is taken off.
  const barProbe = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const fit = () => {
      const probe = barProbe.current?.getBoundingClientRect()
      const below = statusBelow?.current?.getBoundingClientRect().bottom ?? probe?.bottom ?? 0
      setAt(Math.round(below - (probe?.top ?? 0) + STATUS_GAP))
    }
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(document.documentElement)
    if (barProbe.current) ro.observe(barProbe.current)
    if (statusBelow?.current) ro.observe(statusBelow.current)
    return () => ro.disconnect()
  }, [statusBelow])
  const refreshWhen = refresh ?? { isBusy: () => !!held() || (!!inGame && !inGame.away) }
  return (
    <>
      <div ref={barProbe} aria-hidden className="pointer-events-none invisible fixed top-[env(safe-area-inset-top,0px)] left-0 h-[calc(var(--bar)-env(safe-area-inset-top,0px))] w-0" />
      <GlassToaster side="top" align="center" offset={at + (isNewVersionShown ? NEW_VERSION_H : 0)} maxVisible={1} labels={{ less: t('shared.do.collapse'), clear: t('shared.do.clear') }} gather={false} className={cn('pointer-events-none', isStatusHidden && 'invisible')}>
        {() => (
          <GlassToast className="pointer-events-none [&>button[aria-label=Close]]:hidden">
            <GlassToastTitle />
          </GlassToast>
        )}
      </GlassToaster>
      {children}
      <NewVersion when={refreshWhen} at={at} onShown={setIsNewVersionShown} />
      {topLeft && <BarStart>{form(topLeft)}</BarStart>}
      {top && <BarMiddle>{form(top)}</BarMiddle>}
      {(bottomLeft || bottom || bottomRight) &&
        (sideways ? (
          <EndColumn top={form(bottomLeft)} middle={form(bottom)} bottom={form(bottomRight)} lift={footLift} isHidden={isFootHidden} />
        ) : (
          <Foot left={form(bottomLeft)} middle={form(bottom)} right={form(bottomRight)} lift={footLift} align={footAlign} isHidden={isFootHidden} />
        ))}
      {inGame && !isBackInMenu && (
        <BarBack>
          <LeaveMenu inGame={inGame} onCover={onCover} />
        </BarBack>
      )}
      <BarEnd>
        {form(topRight)}
        {room && <RoomCode room={room} />}
        <SettingsMenu
          music={music}
          sections={sections}
          deeds={deeds}
          note={settingsNote}
          own={settingsOpen}
          isClosed={isFootHidden}
          onCover={onCover}
          onQuit={isBackInMenu ? (inGame?.quit ?? (() => go(parent))) : undefined}
          refresh={refreshWhen}
          report={report}
          game={() => ({ ...screenFacts(screenOf(location.pathname) ?? location.pathname), room: room?.code ?? null, isInGame: !!inGame, url: location.pathname + location.search, sinceLoadS: Math.round(performance.now() / 1000) })}
        >
          {menu}
        </SettingsMenu>
      </BarEnd>
      {DEV_PANEL_ENABLED && dev && <DevPanel config={{ ...dev, tunables: dev.without?.includes('rendering') ? dev.tunables : [renderingTuning, ...dev.tunables] }} />}
    </>
  )
}

/** A place's box: it takes no touches itself, its things do. */
const PLACE = 'pointer-events-none flex items-center gap-2 [&>*]:pointer-events-auto'
/** The foot, out of sight and back. */
const HIDING = 'transition-opacity duration-500 ease-out inert:opacity-0'

/**
 * The bar at the foot: its left, middle and right, the middle in the middle of the screen. `lift`: how far it
 * stands over the screen's foot (px). How far up it reaches is var(--foot) on the page.
 */
/**
 * A place's glass is moved by CSS when what is beside it comes, goes or changes size, or the place
 * itself is lifted: glass is told nothing of a move (it would bend the page where it was), so the
 * kit follows it (`followGlass`) from the moment anything in the place resizes, transitions or
 * animates, and when `moved` changes.
 */
function useFollowGlass(box: RefObject<HTMLDivElement | null>, moved?: unknown) {
  useEffect(() => {
    const el = box.current
    if (!el) return
    const follow = () => followGlass(el)
    const ro = new ResizeObserver(follow)
    const watch = () => {
      ro.disconnect()
      ro.observe(el)
      for (const cell of el.children) ro.observe(cell)
    }
    watch()
    const mo = new MutationObserver(watch)
    mo.observe(el, { childList: true })
    el.addEventListener('transitionrun', follow)
    el.addEventListener('animationstart', follow)
    return () => {
      ro.disconnect()
      mo.disconnect()
      el.removeEventListener('transitionrun', follow)
      el.removeEventListener('animationstart', follow)
    }
  }, [box])
  useEffect(() => {
    if (box.current) followGlass(box.current)
  }, [box, moved])
}

function Foot({ left, middle, right, lift, align, isHidden }: { left: ReactNode; middle: ReactNode; right: ReactNode; lift: number; align: 'center' | 'end' | 'under'; isHidden: boolean }) {
  const box = useRef<HTMLDivElement>(null)
  useFollowGlass(box, lift)
  useEffect(() => {
    const el = box.current
    if (!el) return
    const root = document.documentElement.style
    const fit = () => root.setProperty('--foot', `${Math.ceil(innerHeight - el.getBoundingClientRect().top)}px`)
    const ro = new ResizeObserver(fit)
    ro.observe(el)
    addEventListener('resize', fit)
    return () => {
      ro.disconnect()
      removeEventListener('resize', fit)
      root.removeProperty('--foot')
    }
  }, [])
  return (
    <div
      ref={box}
      inert={isHidden}
      className={`${HIDING} pointer-events-none fixed inset-x-0 z-20 grid ${align === 'under' ? 'grid-cols-[auto_minmax(0,1fr)] items-end' : align === 'end' ? 'grid-cols-[1fr_auto_1fr] items-end' : 'grid-cols-[1fr_auto_1fr] items-center'} gap-2 px-3 pt-1 ${lift ? '' : 'pb-[calc(max(12px,env(safe-area-inset-bottom))+8px)]'}`}
      style={{ bottom: lift }}
    >
      <div className={`${PLACE} justify-self-start`}>{left}</div>
      <div className={`${PLACE} flex-col justify-self-center ${align === 'under' ? 'order-last col-span-2' : ''}`}>{middle}</div>
      <div className={`${PLACE} justify-self-end`}>{right}</div>
    </div>
  )
}

/** Held sideways, the foot's places in a column at the right, as the top bar's are at the left (Bar.tsx). */
function EndColumn({ top, middle, bottom, lift, isHidden }: { top: ReactNode; middle: ReactNode; bottom: ReactNode; lift: number; isHidden: boolean }) {
  const box = useRef<HTMLDivElement>(null)
  useFollowGlass(box, lift)
  return (
    <div
      ref={box}
      inert={isHidden}
      className={`${HIDING} pointer-events-none fixed top-0 right-0 z-20 grid grid-rows-[1fr_auto_1fr] justify-items-end gap-2 pt-[max(8px,env(safe-area-inset-top))] pr-[max(12px,env(safe-area-inset-right))] ${lift ? 'pb-2' : 'pb-[max(8px,env(safe-area-inset-bottom))]'}`}
      style={{ bottom: lift }}
    >
      <div className={`${PLACE} flex-col items-end self-start`}>{top}</div>
      <div className={`${PLACE} flex-col items-end self-center`}>{middle}</div>
      <div className={`${PLACE} flex-col items-end self-end`}>{bottom}</div>
    </div>
  )
}

/** The room's code: a tap shares its link (or copies it). */
function RoomCode({ room }: { room: Room }) {
  // Held sideways, in the bar's column (Bar.tsx), the icon alone; so too on a narrow screen with `icon`. (Then no
  // label at all: an empty one would still take the button's gap, and push the icon off its middle.)
  const sideways = useLandscapePhone()
  const narrow = useNarrow()
  const alone = sideways || (!!room.icon && narrow)
  return (
    <GlassButton size="lg" material="clear" className={alone ? 'w-12 !px-0' : ''} icon={<Icon icon={Share03Icon} />} aria-label={t('shared.room.share', { code: room.code })} onClick={() => share(room.link)}>
      {!alone && (
        <>
          <span className="font-normal text-muted-foreground max-sm:hidden">{t('shared.room.name')}</span>
          <span className="font-mono text-[17px] tracking-[0.12em]">{room.code}</span>
        </>
      )}
    </GlassButton>
  )
}

/** Back from a game in progress: to step away (going back to it later finds it again), where the game allows, or to quit it. */
function LeaveMenu({ inGame, onCover }: { inGame: InGame; onCover?: (open: boolean) => void }) {
  const up = SCREENS[screenOf(location.pathname) ?? '/']?.parent ?? '/'
  return (
    <GlassDropdownMenu over="edge" onOpenChange={onCover}>
      <GlassDropdownMenuTrigger className="h-12 w-12 px-0" aria-label={t('shared.do.back')}>
        <Icon icon={ArrowLeft01Icon} />
      </GlassDropdownMenuTrigger>
      {/* The harmless one first: it opens where the button was, under a second tap. */}
      <GlassDropdownMenuContent side="bottom" align="start">
        {inGame.away && <GlassDropdownMenuItem onSelect={() => go(up)}>{t('shared.room.leave')}</GlassDropdownMenuItem>}
        <GlassDropdownMenuItem destructive onSelect={inGame.quit}>
          {t('shared.do.quit')}
        </GlassDropdownMenuItem>
      </GlassDropdownMenuContent>
    </GlassDropdownMenu>
  )
}

/**
 * The settings menu: the player's settings every game shares, then the game's own (`children`), then 遇到问题 (only
 * one signed in may report a problem, worker/reports.ts), 刷新 (where the site runs as an app, RefreshPage.tsx) and the account's.
 */
function SettingsMenu({
  music,
  sections,
  deeds = [],
  note,
  own,
  isClosed,
  onCover,
  onQuit,
  refresh,
  report,
  game,
  children,
}: {
  music: boolean
  sections?: SettingsSection[]
  deeds?: SettingsDeed[]
  note?: ReactNode
  own?: { is: boolean; onChange: (is: boolean) => void }
  /** A scene is played out over the game: the dialog goes. */
  isClosed: boolean
  onCover?: (open: boolean) => void
  /** The way out of a game whose bar has none. */
  onQuit?: () => void
  refresh: RefreshWhen
  report?: ReportPlace
  game: () => Record<string, unknown>
  children?: ReactNode
}) {
  const [settings, change] = useSettings()
  const coarse = useCoarse()
  const { user } = useAccount()
  const [renaming, setRenaming] = useState(false)
  const [reporting, setReporting] = useState(false)
  // (The browser's own button is not there where the site runs as an app.)
  const isInstalled = useInstalled()
  const { ask, dialog: refreshDialog } = useRefreshPage(refresh)
  const onRefresh = isInstalled ? ask : null
  const sideways = useLandscapePhone()
  const [isOpenHere, setIsOpenHere] = useState(false)
  const isOpen = own ? own.is : isOpenHere
  const cover = (is: boolean) => {
    if (own) own.onChange(is)
    else setIsOpenHere(is)
    onCover?.(is)
  }
  useEffect(() => {
    if (isClosed && isOpen) cover(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isClosed])
  return (
    <>
      {sections ? (
        <>
          {!own && (
            <GlassButton size="lg" aria-label={t('shared.settings.title')} className="w-12 !px-0" onClick={() => cover(true)}>
              <Icon icon={Settings01Icon} />
            </GlassButton>
          )}
          <SettingsPanel
            note={note}
            open={isOpen}
            onOpenChange={cover}
            sections={[
              { key: 'sound', name: t('shared.settings.sound'), icon: VolumeHighIcon, content: <SoundSettings>{sections.find(isSound)?.content}</SoundSettings> },
              ...sections.filter((s) => !isSound(s)),
              ...(localesNow().length > 1 ? [{ key: 'language', name: t('shared.settings.language'), icon: LanguageSquareIcon, content: <LanguageSettings /> }] : []),
              ...(user ? [{ key: 'account', name: t('shared.settings.account'), icon: UserIcon, content: <AccountSettings /> }] : []),
            ]}
            deeds={[
              ...deeds,
              ...(user ? [{ key: 'report', name: t('shared.report.title'), icon: MessageQuestionIcon, onSelect: () => setReporting(true) }] : []),
              ...(onRefresh ? [{ key: 'refresh', name: t('shared.do.refresh'), icon: Refresh01Icon, onSelect: onRefresh }] : []),
              ...(onQuit ? [{ key: 'quit', name: t('shared.do.quit'), icon: Logout01Icon, isDestructive: true, onSelect: onQuit }] : []),
            ]}
          />
        </>
      ) : (
        <GlassMenu onOpenChange={onCover}>
          <GlassMenuTrigger aria-label={t('shared.settings.title')} className="w-12 px-0">
            <Icon icon={Settings01Icon} />
          </GlassMenuTrigger>
          {/* Held sideways, from the bottom of the bar's column (Bar.tsx), out to its right. */}
          <GlassMenuContent side={sideways ? 'right' : 'bottom'} align="end">
            {music && (
              <GlassMenuCheckboxItem value="music" checked={settings.music} onCheckedChange={(v) => change({ music: v })}>
                {t('shared.settings.music')}
              </GlassMenuCheckboxItem>
            )}
            <GlassMenuCheckboxItem value="effects" checked={settings.effects} onCheckedChange={(v) => change({ effects: v })}>
              {t('shared.settings.effects')}
            </GlassMenuCheckboxItem>
            {TILT_ENABLED && coarse && (
              <GlassMenuCheckboxItem value="tilt" checked={settings.tilt} onCheckedChange={(v) => change({ tilt: v })}>
                {t('shared.settings.tilt')}
              </GlassMenuCheckboxItem>
            )}
            {children && (
              <>
                <GlassMenuSeparator />
                {children}
              </>
            )}
            {onQuit && (
              <>
                <GlassMenuSeparator />
                <GlassMenuItem value="quit" destructive onSelect={onQuit}>
                  {t('shared.do.quit')}
                </GlassMenuItem>
              </>
            )}
            {(user || onRefresh) && <GlassMenuSeparator />}
            {user && (
              <GlassMenuItem value="report" onSelect={() => setReporting(true)}>
                {t('shared.report.title')}
              </GlassMenuItem>
            )}
            {onRefresh && (
              <GlassMenuItem value="refresh" onSelect={onRefresh}>
                {t('shared.do.refresh')}
              </GlassMenuItem>
            )}
            {user && (
              <>
                <GlassMenuSeparator />
                <GlassMenuGroup>
                  <GlassMenuLabel>{user.name}</GlassMenuLabel>
                  <GlassMenuItem value="rename" onSelect={() => setRenaming(true)}>
                    {t('shared.account.rename')}
                  </GlassMenuItem>
                  <GlassMenuItem value="signOut" destructive onSelect={() => void signOut()}>
                    {t('shared.account.signOut')}
                  </GlassMenuItem>
                </GlassMenuGroup>
              </>
            )}
          </GlassMenuContent>
        </GlassMenu>
      )}
      <RefreshDialog {...refreshDialog} onCover={onCover} />
      {user && (
        <ReportProblem
          open={reporting}
          place={report}
          game={game}
          onOpen={() => onCover?.(true)}
          onClose={() => {
            setReporting(false)
            onCover?.(false)
          }}
        />
      )}
      {user && (
        <Rename
          open={renaming}
          name={user.name}
          onClose={() => {
            setRenaming(false)
            onCover?.(false)
          }}
          onOpen={() => onCover?.(true)}
        />
      )}
    </>
  )
}
