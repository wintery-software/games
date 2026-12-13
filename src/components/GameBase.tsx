import { type ReactNode, type RefObject, useEffect, useRef, useState } from 'react'
import { ArrowLeft01Icon, Settings01Icon, Share03Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'

import { BarBack, BarEnd, BarMiddle } from '@/components/Bar'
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
 * A thing a game hands GameBase to place, in both its forms, always: as it is laid out on a phone held upright
 * (and on a larger screen), and on a phone held sideways (landscape-phone, layout.ts), where only round 48 px
 * icon buttons fit the columns. GameBase shows the one the screen calls for.
 */
export type Forms = { upright: ReactNode; sideways: ReactNode }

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
 *
 * The game's own things, each in both its forms (Forms): `middle`, in the middle of the top bar, or held sideways
 * at the top right of the bar's column; `controls`, the game's actions, in a bar at the foot of the screen (its
 * height is var(--foot), for the game to keep clear of), or held sideways in a column at the right, the bar's
 * column mirrored (var(--end) is where it begins, from the right; global.css).
 */
export default function GameBase({
  dev,
  statusBelow,
  room,
  music = false,
  menu,
  middle,
  controls,
  onQuit,
  onCover,
  children,
}: {
  dev?: DevConfig
  statusBelow?: RefObject<HTMLElement | null>
  room?: Room | null
  music?: boolean
  menu?: ReactNode
  middle?: Forms
  controls?: Forms
  onQuit?: () => void
  onCover?: (open: boolean) => void
  children: ReactNode
}) {
  const [settings] = useSettings()
  const sideways = useLandscapePhone()
  // The 3D camera leans with the phone, in every game.
  useTilt(TILT_ENABLED && settings.tilt)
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
      {middle &&
        (sideways ? (
          <div className="pointer-events-none fixed top-[max(8px,env(safe-area-inset-top))] left-[calc(var(--side)+8px)] z-20 [&>*]:pointer-events-auto">{middle.sideways}</div>
        ) : (
          <BarMiddle>{middle.upright}</BarMiddle>
        ))}
      {controls && (sideways ? <EndColumn>{controls.sideways}</EndColumn> : <Foot>{controls.upright}</Foot>)}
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

/** The game's controls at the foot of the screen; their height is var(--foot) on the page. */
function Foot({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = box.current
    if (!el) return
    const root = document.documentElement.style
    const ro = new ResizeObserver(() => root.setProperty('--foot', `${Math.ceil(el.getBoundingClientRect().height)}px`))
    ro.observe(el)
    return () => {
      ro.disconnect()
      root.removeProperty('--foot')
    }
  }, [])
  return (
    <div ref={box} className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex flex-col items-center px-3 pt-1 pb-[calc(max(12px,env(safe-area-inset-bottom))+8px)] [&>*]:pointer-events-auto">
      {children}
    </div>
  )
}

/** Held sideways, the game's controls in a column at the right, as the bar's column is at the left (Bar.tsx). */
function EndColumn({ children }: { children: ReactNode }) {
  return (
    <div className="pointer-events-none fixed top-0 right-0 bottom-0 z-20 flex flex-col items-end justify-end gap-2 pt-[max(8px,env(safe-area-inset-top))] pr-[max(12px,env(safe-area-inset-right))] pb-[max(8px,env(safe-area-inset-bottom))] [&>*]:pointer-events-auto">
      {children}
    </div>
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
