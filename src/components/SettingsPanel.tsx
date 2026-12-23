import { type KeyboardEvent, type ReactNode, useEffect, useRef, useState } from 'react'
import { ArrowRight01Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon, type IconSvgElement } from '@hugeicons/react'
import { cn } from 'cn'

import { ACCENT } from '@/components/accent'
import { DialogHead } from '@/components/DialogHead'
import { GlassButtonGroup, GlassButtonGroupItem, GlassDialog, GlassDialogContent, GlassDialogTitle } from '@/components/kit'
import { useLandscapePhone, useNarrow } from '@/components/layout'

// A game's settings, all in one dialog in two panes, as a car's screen or a tablet has them: at the left the kinds of
// settings, at the right the ones of the kind chosen (made of SettingsRows.tsx). A phone held upright has room for one
// pane: the kinds, and from there on to the settings, with the way back at the top left. The dialog keeps its size.

/** A kind of settings. */
export type SettingsSection = { key: string; name: string; icon: IconSvgElement; content: ReactNode }
/** Something done from the settings, under the kinds of them: the dialog closes for it. */
export type SettingsDeed = { key: string; name: string; icon: IconSvgElement; isDestructive?: boolean; onSelect: () => void }

const CHOSEN = `${ACCENT} hover:bg-sky-200 dark:hover:bg-sky-300`
const FIELDS = 'button:not(:disabled), a[href], [role=switch], select'
const INSIDE = 'min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 pb-6 landscape-phone:px-5 landscape-phone:pb-4'

/** The control before or after the one that has the focus. */
function step(box: HTMLElement, by: number) {
  const all = [...box.querySelectorAll<HTMLElement>(FIELDS)]
  const at = all.indexOf(document.activeElement as HTMLElement)
  all[Math.max(0, Math.min(all.length - 1, at + by))]?.focus()
}

export default function SettingsPanel({ open, onOpenChange, sections, deeds = [] }: { open: boolean; onOpenChange: (open: boolean) => void; sections: SettingsSection[]; deeds?: SettingsDeed[] }) {
  const isOnePane = useNarrow() && !useLandscapePhone()
  const [key, setKey] = useState(sections[0].key)
  /** In one pane: whether it is the settings', not the kinds'. */
  const [isIn, setIsIn] = useState(false)
  const list = useRef<HTMLDivElement>(null)
  const pane = useRef<HTMLDivElement>(null)
  const at = Math.max(0, sections.findIndex((s) => s.key === key))
  const section = sections[at]
  /** The settings come in from the side of the kind they are of. */
  const was = useRef(at)
  const way = Math.sign(at - was.current)
  useEffect(() => void (was.current = at), [at])
  useEffect(() => {
    if (open) setIsIn(false)
  }, [open])

  const enter = (k: string) => {
    setKey(k)
    setIsIn(true)
  }
  const toChosen = () => list.current?.querySelector<HTMLElement>('[data-chosen]') ?? null
  const back = () => {
    setIsIn(false)
    // (Out of sight it takes no focus.)
    requestAnimationFrame(() => toChosen()?.focus())
  }
  const onListKey = (e: KeyboardEvent) => {
    const by = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0
    if (by) step(list.current!, by)
    else if (e.key === 'ArrowRight' && !isOnePane) step(pane.current!, 1)
    else return
    e.preventDefault()
  }
  const onPaneKey = (e: KeyboardEvent) => {
    const by = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0
    if (by) step(pane.current!, by)
    else if (e.key === 'ArrowLeft') back()
    else return
    e.preventDefault()
  }

  const item = 'w-full justify-start gap-3 rounded-xl !px-3 text-[15px]'
  const kinds = (
    <nav ref={list} aria-label="设置" onKeyDown={onListKey} className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto overscroll-contain px-3 pb-3">
      <GlassButtonGroup orientation="vertical" size={isOnePane ? 'lg' : 'md'} className="w-full !bg-transparent">
        {sections.map((s) => {
          const isOn = !isOnePane && s === section
          return (
            <GlassButtonGroupItem
              key={s.key}
              data-chosen={s === section ? '' : undefined}
              tabIndex={isOnePane || s === section ? undefined : -1}
              aria-current={isOn || undefined}
              className={cn(item, isOn && CHOSEN)}
              // (Gone through by the keyboard, each is shown as it is come to; pressed, one goes on into it.)
              onFocus={() => !isOnePane && setKey(s.key)}
              onClick={(e) => (isOnePane ? enter(s.key) : (setKey(s.key), !e.detail && step(pane.current!, 1)))}
            >
              <HugeiconsIcon icon={s.icon} className="!size-5" />
              {s.name}
              {isOnePane && <HugeiconsIcon icon={ArrowRight01Icon} className="ml-auto !size-4 opacity-50" />}
            </GlassButtonGroupItem>
          )
        })}
      </GlassButtonGroup>
      {!!deeds.length && (
        <GlassButtonGroup orientation="vertical" size={isOnePane ? 'lg' : 'md'} className="mt-auto w-full !bg-transparent">
          {deeds.map((d) => (
            <GlassButtonGroupItem key={d.key} className={cn(item, d.isDestructive && 'text-red-600 dark:text-red-400')} onClick={() => (onOpenChange(false), d.onSelect())}>
              <HugeiconsIcon icon={d.icon} className="!size-5" />
              {d.name}
            </GlassButtonGroupItem>
          ))}
        </GlassButtonGroup>
      )}
    </nav>
  )
  const settings = (
    <div ref={pane} role="region" aria-label={section.name} onKeyDown={onPaneKey} className={INSIDE}>
      <div key={section.key} className={cn('flex min-h-full flex-col gap-5', !isOnePane && way && 'animate-in fade-in duration-250 ease-out motion-reduce:animate-none', !isOnePane && (way > 0 ? 'slide-in-from-bottom-4' : way < 0 && 'slide-in-from-top-4'))}>
        {section.content}
      </div>
    </div>
  )

  return (
    <GlassDialog open={open} onOpenChange={onOpenChange}>
      <GlassDialogContent
        initialFocus={toChosen}
        className="flex h-[min(84dvh,640px)] max-h-none w-[min(92vw,840px)] max-w-none flex-col !gap-0 overflow-hidden !p-0 sm:max-w-none landscape-phone:h-[calc(100dvh-1rem)] landscape-phone:w-[min(840px,calc(100vw-2*max(12px,env(safe-area-inset-left),env(safe-area-inset-right))))]"
      >
        {isOnePane ? (
          <div className="min-h-0 flex-1 overflow-hidden rounded-[inherit]">
            <div className={cn('grid h-full w-[200%] grid-cols-2 transition-transform duration-300 ease-out motion-reduce:transition-none', isIn && '-translate-x-1/2')}>
              <div inert={isIn} className="flex min-h-0 flex-col">
                <div className="px-6 pt-5 pb-3">
                  <DialogHead title="设置" />
                </div>
                {kinds}
              </div>
              <div inert={!isIn} className="flex min-h-0 flex-col">
                <div className="px-6 pt-5 pb-3">
                  <DialogHead title={section.name} onBack={back} />
                </div>
                {settings}
              </div>
            </div>
          </div>
        ) : (
          <div className="grid min-h-0 flex-1 grid-cols-[208px_1fr] landscape-phone:grid-cols-[176px_1fr]">
            <div className="flex min-h-0 flex-col border-r border-current/10 pt-5 landscape-phone:pt-3">
              <GlassDialogTitle className="px-6 pb-3 landscape-phone:pb-2">设置</GlassDialogTitle>
              {kinds}
            </div>
            <div className="flex min-h-0 min-w-0 flex-col pt-5 landscape-phone:pt-3">
              <div className="px-6 pb-3 landscape-phone:px-5 landscape-phone:pb-2">
                <DialogHead title={section.name} />
              </div>
              {settings}
            </div>
          </div>
        )}
      </GlassDialogContent>
    </GlassDialog>
  )
}
