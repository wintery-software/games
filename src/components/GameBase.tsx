import { type ReactNode, type RefObject, useEffect, useState } from 'react'
import { ArrowLeft01Icon, Settings01Icon, Share03Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'

import { BarBack, BarEnd } from '@/components/Bar'
import { rename, signOut, useAccount } from '@/components/account'
import DevPanel from '@/components/DevPanel'
import { GlassButton } from '@/components/liquid-glass'
import { GlassDropdownMenu, GlassDropdownMenuContent, GlassDropdownMenuItem, GlassDropdownMenuTrigger } from '@/components/liquid-glass/glass-dropdown-menu'
import { GlassDialog, GlassDialogClose, GlassDialogContent, GlassDialogDescription, GlassDialogFooter, GlassDialogTitle } from '@/components/liquid-glass/glass-dialog'
import { GlassInput } from '@/components/liquid-glass/glass-input'
import { GlassMenu, GlassMenuCheckboxItem, GlassMenuContent, GlassMenuGroup, GlassMenuItem, GlassMenuLabel, GlassMenuSeparator, GlassMenuTrigger } from '@/components/liquid-glass/glass-menu'
import { GlassToast, GlassToaster, GlassToastTitle } from '@/components/liquid-glass/glass-toast'
import { useLandscapePhone } from '@/components/layout'
import { go, SCREENS, screenOf } from '@/components/nav'
import { share } from '@/components/share'
import { useCoarse } from '@/components/useCoarse'
import { useSettings } from '@/components/useSettings'
import { TILT_ENABLED, useTilt } from '@/components/useTilt'
import { renderingTuning } from '@/game/rendering'
import type { DevConfig } from '@/game/tunable'

/**
 * The panel: on the dev server, and on a local build made with PUBLIC_DEV_PANEL=1 in .env (to tune on a phone,
 * which the dev server is slow for). Never on the site itself: the deploys are built without .env.
 */
const DEV_PANEL = import.meta.env.DEV || (import.meta.env.PUBLIC_DEV_PANEL === '1' && typeof location !== 'undefined' && location.hostname !== 'games.wintery.io')

/** Between the game's top row and the status under it (px). */
const STATUS_GAP = 12

/** An online room: its code, and the link that brings another player into it. */
export type Room = { code: string; link: string }

/**
 * What every game's screen is set in: the game; its status, in toasts, the same in every game (see
 * status.ts), at the top in the middle, just under `statusBelow` (the game's own top row; under the bar
 * without one); and on the dev server the panel (the same for every game), with the settings every game
 * shares first, then the settings and actions the game hands it.
 *
 * In the top bar, the same in every game: the way back (the bar's own, or with `onQuit`, a menu to step
 * away or to quit the room); at the end the room's code to share (`room`, while others may still join),
 * then the settings menu: the player's settings every game shares (`music` for a game that has music),
 * then the game's own items (`menu`). `onCover` hears a menu open over the game, and close.
 */
export default function GameBase({
  dev,
  statusBelow,
  room,
  music = false,
  menu,
  onQuit,
  onCover,
  children,
}: {
  dev?: DevConfig
  statusBelow?: RefObject<HTMLElement | null>
  room?: Room | null
  music?: boolean
  menu?: ReactNode
  onQuit?: () => void
  onCover?: (open: boolean) => void
  children: ReactNode
}) {
  const [settings] = useSettings()
  // The 3D camera leans with the phone, in every game.
  useTilt(TILT_ENABLED && settings.tilt)
  // Safari pinches the page whatever touch-action says (global.css): not in a game.
  useEffect(() => {
    const stop = (e: Event) => {
      if (document.querySelector('header[data-game]')) e.preventDefault()
    }
    for (const kind of ['gesturestart', 'gesturechange']) document.addEventListener(kind, stop, { passive: false })
    return () => {
      for (const kind of ['gesturestart', 'gesturechange']) document.removeEventListener(kind, stop)
    }
  }, [])
  const [at, setAt] = useState(16)
  useEffect(() => {
    const fit = () => {
      const el = statusBelow?.current
      const bar = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--bar')) || 0
      setAt(Math.round((el ? el.getBoundingClientRect().bottom : bar) + STATUS_GAP))
    }
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(document.documentElement)
    if (statusBelow?.current) ro.observe(statusBelow.current)
    return () => ro.disconnect()
  }, [statusBelow])
  return (
    <>
      <GlassToaster side="top" align="center" offset={at} maxVisible={1} labels={{ less: '收起', clear: '清除' }} gather={false} className="pointer-events-none">
        {() => (
          <GlassToast className="pointer-events-none [&>button[aria-label=Close]]:hidden">
            <GlassToastTitle />
          </GlassToast>
        )}
      </GlassToaster>
      {children}
      {onQuit && (
        <BarBack>
          <LeaveMenu onQuit={onQuit} onCover={onCover} />
        </BarBack>
      )}
      <BarEnd>
        {room && <RoomCode room={room} />}
        <SettingsMenu music={music} onCover={onCover}>
          {menu}
        </SettingsMenu>
      </BarEnd>
      {DEV_PANEL && dev && <DevPanel config={{ ...dev, tunables: [renderingTuning, ...dev.tunables] }} />}
    </>
  )
}

/** The room's code: a tap shares its link (or copies it). */
function RoomCode({ room }: { room: Room }) {
  return (
    // Held sideways, in the bar's column (Bar.tsx), the icon alone.
    <GlassButton size="lg" material="clear" className="landscape-phone:w-12 landscape-phone:!px-0" icon={<HugeiconsIcon icon={Share03Icon} />} aria-label={`分享房间 ${room.code}`} onClick={() => share(room.link)}>
      <span className="font-normal text-slate-500 max-sm:hidden landscape-phone:hidden dark:text-slate-400">房间</span>
      <span className="font-mono text-[17px] tracking-[0.12em] landscape-phone:hidden">{room.code}</span>
    </GlassButton>
  )
}

/** Back from a room: to step away (going back to it later finds it again), or to quit it, which ends it for everyone. */
function LeaveMenu({ onQuit, onCover }: { onQuit: () => void; onCover?: (open: boolean) => void }) {
  const up = SCREENS[screenOf(location.pathname) ?? '/']?.parent ?? '/'
  return (
    <GlassDropdownMenu over="edge" onOpenChange={onCover}>
      <GlassDropdownMenuTrigger className="h-12 w-12 px-0" aria-label="返回">
        <HugeiconsIcon icon={ArrowLeft01Icon} />
      </GlassDropdownMenuTrigger>
      {/* The harmless one first: it opens where the button was, under a second tap. */}
      <GlassDropdownMenuContent side="bottom" align="start">
        <GlassDropdownMenuItem onSelect={() => go(up)}>暂时离开</GlassDropdownMenuItem>
        <GlassDropdownMenuItem destructive onSelect={onQuit}>
          退出游戏
        </GlassDropdownMenuItem>
      </GlassDropdownMenuContent>
    </GlassDropdownMenu>
  )
}

/** The settings menu: the player's settings every game shares, then the game's own (`children`), then the account's. */
function SettingsMenu({ music, onCover, children }: { music: boolean; onCover?: (open: boolean) => void; children?: ReactNode }) {
  const [settings, change] = useSettings()
  const coarse = useCoarse()
  const { user } = useAccount()
  const [renaming, setRenaming] = useState(false)
  const sideways = useLandscapePhone()
  return (
    <>
      <GlassMenu onOpenChange={onCover}>
        <GlassMenuTrigger aria-label="设置" className="w-12 px-0">
          <HugeiconsIcon icon={Settings01Icon} />
        </GlassMenuTrigger>
        {/* Held sideways, from the bottom of the bar's column (Bar.tsx), out to its right. */}
        <GlassMenuContent side={sideways ? 'right' : 'bottom'} align="end">
          {music && (
            <GlassMenuCheckboxItem value="music" checked={settings.music} onCheckedChange={(v) => change({ music: v })}>
              音乐
            </GlassMenuCheckboxItem>
          )}
          <GlassMenuCheckboxItem value="effects" checked={settings.effects} onCheckedChange={(v) => change({ effects: v })}>
            音效
          </GlassMenuCheckboxItem>
          {TILT_ENABLED && coarse && (
            <GlassMenuCheckboxItem value="tilt" checked={settings.tilt} onCheckedChange={(v) => change({ tilt: v })}>
              重力感应
            </GlassMenuCheckboxItem>
          )}
          {children && (
            <>
              <GlassMenuSeparator />
              {children}
            </>
          )}
          {user && (
            <>
              <GlassMenuSeparator />
              <GlassMenuGroup>
                <GlassMenuLabel>{user.name}</GlassMenuLabel>
                <GlassMenuItem value="rename" onSelect={() => setRenaming(true)}>
                  修改昵称
                </GlassMenuItem>
                <GlassMenuItem value="signOut" destructive onSelect={() => void signOut()}>
                  退出登录
                </GlassMenuItem>
              </GlassMenuGroup>
            </>
          )}
        </GlassMenuContent>
      </GlassMenu>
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

/** A new name for the account, as the sign-in asks for one (1 to 12 characters; the server says). */
function Rename({ open, name, onOpen, onClose }: { open: boolean; name: string; onOpen: () => void; onClose: () => void }) {
  const [value, setValue] = useState(name)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    if (!open) return
    setValue(name)
    setFailed(false)
    onOpen()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])
  const save = async () => {
    setBusy(true)
    const ok = await rename(value).catch(() => false)
    setBusy(false)
    if (ok) onClose()
    else setFailed(true)
  }
  return (
    <GlassDialog open={open} onOpenChange={(o) => !o && !busy && onClose()}>
      <GlassDialogContent className="w-[min(92vw,380px)]">
        <GlassDialogTitle>修改昵称</GlassDialogTitle>
        {failed && <GlassDialogDescription className="text-red-600 dark:text-red-400">昵称需为 1 至 12 个字</GlassDialogDescription>}
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void save()
          }}
        >
          <GlassInput size="lg" className="w-full" placeholder="昵称" maxLength={12} autoComplete="nickname" value={value} onValueChange={(v) => setValue(String(v ?? ''))} clearLabel="清除" />
        </form>
        <GlassDialogFooter>
          <GlassDialogClose disabled={busy}>取消</GlassDialogClose>
          <GlassButton
            size="md"
            material="tinted"
            className="bg-sky-700 text-white dark:bg-sky-400 dark:text-sky-950"
            disabled={busy || !value.trim() || value.trim() === name}
            onClick={() => void save()}
          >
            保存
          </GlassButton>
        </GlassDialogFooter>
      </GlassDialogContent>
    </GlassDialog>
  )
}
