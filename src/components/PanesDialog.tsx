import { type KeyboardEvent, type ReactNode, useEffect, useRef, useState } from 'react'
import { ArrowRight01Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon, type IconSvgElement } from '@hugeicons/react'
import { cn } from 'cn'

import { CHOSEN } from '@/components/accent'
import { DialogHead } from '@/components/DialogHead'
import { useWindows } from '@/components/FloatingWindow'
import { GlassButtonGroup, GlassButtonGroupItem, GlassDialog, GlassDialogContent, GlassDialogTitle } from '@/components/kit'
import { useUprightPhone } from '@/components/layout'

// A dialog in two panes, as a car's screen or a tablet has its settings: at the left the kinds of what it holds, at the
// right those of the kind chosen. A game's settings (SettingsPanel.tsx) and Weat's codex (WeatCodex.tsx) are each one. A
// phone held upright has room for one pane: the kinds, and from there on to the kind's own, with the way back at the top
// left. The dialog keeps its size.

/** A kind of what the dialog holds. `note`: told at the end of its row. `isFilled`: its content takes the pane's whole room, and scrolls in it by itself. */
export type PaneSection = { key: string; name: string; icon: IconSvgElement; note?: ReactNode; content: ReactNode; isFilled?: boolean }
/** Something done from the dialog, under the kinds: the dialog closes for it. */
export type PaneDeed = { key: string; name: string; icon: IconSvgElement; isDestructive?: boolean; onSelect: () => void }

const SLIDERS = '[role=slider], input[type=range]'
const FIELDS = `button:not(:disabled), a[href], [role=switch], select, ${SLIDERS}`
const INSIDE = 'min-h-0 flex-1 px-6 pb-6 landscape-phone:px-5 landscape-phone:pb-4'

/** The control before or after the one that has the focus. */
function step(box: HTMLElement, by: number) {
  const all = [...box.querySelectorAll<HTMLElement>(FIELDS)]
  const at = all.indexOf(document.activeElement as HTMLElement)
  all[Math.max(0, Math.min(all.length - 1, at + by))]?.focus()
}

/** `note`: told beside the title. `name`: by which its place is kept, where it floats (FloatingWindow.tsx). */
export function PanesDialog({ name, open, onOpenChange, title, note, sections, deeds = [] }: { name?: string; open: boolean; onOpenChange: (open: boolean) => void; title: string; note?: ReactNode; sections: PaneSection[]; deeds?: PaneDeed[] }) {
  const isOnePane = useUprightPhone()
  /** Over a game that goes on, whose keys stay its own: the focus is not taken. */
  const isFloating = !!useWindows()
  const [key, setKey] = useState(sections[0].key)
  /** In one pane: whether it is the chosen kind's own, not the kinds'. */
  const [isIn, setIsIn] = useState(false)
  const list = useRef<HTMLDivElement>(null)
  const pane = useRef<HTMLDivElement>(null)
  const at = Math.max(0, sections.findIndex((s) => s.key === key))
  const section = sections[at]
  /** What is in the pane comes in from the side its kind is at. */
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
    if (!isFloating) requestAnimationFrame(() => toChosen()?.focus())
  }
  const onListKey = (e: KeyboardEvent) => {
    const by = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0
    if (by) step(list.current!, by)
    else if (e.key === 'ArrowRight' && !isOnePane) step(pane.current!, 1)
    else return
    e.preventDefault()
  }
  const isInPane = (e: KeyboardEvent) => !!pane.current?.contains(e.target as Node)
  const onPaneKey = (e: KeyboardEvent) => {
    // (Left and right are a slider's own, and a field's; and of a dialog opened from the pane, whose keys come here too, all are its own.)
    if (!isInPane(e) || (e.target as HTMLElement).matches(`${SLIDERS}, input, textarea`)) return
    const by = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0
    if (by) step(pane.current!, by)
    else if (e.key === 'ArrowLeft') back()
    else return
    e.preventDefault()
  }
  /** Up and down go on from a slider too: taken before it has them, as it would change its value by them. */
  const onPaneKeyFirst = (e: KeyboardEvent) => {
    const by = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0
    if (!by || !isInPane(e) || !(e.target as HTMLElement).matches(SLIDERS)) return
    step(pane.current!, by)
    e.preventDefault()
    e.stopPropagation()
  }

  const item = 'w-full justify-start gap-3 rounded-2xl !px-3 text-[15px]'
  const kinds = (
    <nav ref={list} aria-label={title} onKeyDown={onListKey} className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto overscroll-contain px-3 pb-3">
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
              {(s.note || isOnePane) && (
                <span className="ml-auto flex items-center gap-2">
                  {s.note}
                  {isOnePane && <HugeiconsIcon icon={ArrowRight01Icon} className="!size-4 opacity-50" />}
                </span>
              )}
            </GlassButtonGroupItem>
          )
        })}
      </GlassButtonGroup>
      {!!deeds.length && (
        <GlassButtonGroup orientation="vertical" size={isOnePane ? 'lg' : 'md'} className="mt-auto w-full !bg-transparent">
          {deeds.map((d) => (
            <GlassButtonGroupItem key={d.key} className={cn(item, d.isDestructive && 'text-destructive')} onClick={() => (onOpenChange(false), d.onSelect())}>
              <HugeiconsIcon icon={d.icon} className="!size-5" />
              {d.name}
            </GlassButtonGroupItem>
          ))}
        </GlassButtonGroup>
      )}
    </nav>
  )
  const inside = (
    <div ref={pane} role="region" aria-label={section.name} onKeyDownCapture={onPaneKeyFirst} onKeyDown={onPaneKey} className={cn(INSIDE, section.isFilled ? 'overflow-hidden' : 'overflow-y-auto overscroll-contain')}>
      <div key={section.key} className={cn('flex flex-col gap-5', section.isFilled ? 'h-full' : 'min-h-full', !isOnePane && way && 'animate-in fade-in duration-250 ease-out motion-reduce:animate-none', !isOnePane && (way > 0 ? 'slide-in-from-bottom-4' : way < 0 && 'slide-in-from-top-4'))}>
        {section.content}
      </div>
    </div>
  )

  return (
    <GlassDialog data-window={name} open={open} onOpenChange={onOpenChange}>
      <GlassDialogContent
        initialFocus={isFloating ? undefined : toChosen}
        className={cn(
          'flex h-[min(84dvh,640px)] max-h-none w-[min(92vw,840px)] max-w-none flex-col !gap-0 overflow-hidden !p-0 sm:max-w-none landscape-phone:h-[calc(100dvh-1rem)] landscape-phone:w-[min(840px,calc(100vw-2*max(12px,env(safe-area-inset-left),env(safe-area-inset-right))))]',
          // (A dialog opened from it dims it, as the page behind it is: both are the same black.)
          'after:pointer-events-none after:absolute after:inset-0 after:z-10 after:rounded-[inherit] after:bg-scrim/60 after:opacity-0 after:transition-opacity after:duration-200 data-nested-dialog-open:after:opacity-100',
        )}
      >
        {isOnePane ? (
          <div className="min-h-0 flex-1 overflow-hidden rounded-[inherit]">
            <div className={cn('grid h-full w-[200%] grid-cols-2 transition-transform duration-300 ease-out motion-reduce:transition-none', isIn && '-translate-x-1/2')}>
              <div inert={isIn} className="flex min-h-0 flex-col">
                <div className="px-6 pt-5 pb-3">
                  <DialogHead title={title}>{note}</DialogHead>
                </div>
                {kinds}
              </div>
              <div inert={!isIn} className="flex min-h-0 flex-col">
                <div className="px-6 pt-5 pb-3">
                  <DialogHead title={section.name} onBack={back}>
                    {section.note}
                  </DialogHead>
                </div>
                {inside}
              </div>
            </div>
          </div>
        ) : (
          <div className="grid min-h-0 flex-1 grid-cols-[minmax(208px,max-content)_1fr] landscape-phone:grid-cols-[minmax(192px,max-content)_1fr]">
            <div className="flex min-h-0 flex-col border-r border-current/10 pt-5 landscape-phone:pt-3">
              <div data-window-head="" className="flex items-baseline justify-between px-6 pb-3 landscape-phone:pb-2">
                <GlassDialogTitle>{title}</GlassDialogTitle>
                {note}
              </div>
              {kinds}
            </div>
            <div className="flex min-h-0 min-w-0 flex-col pt-5 landscape-phone:pt-3">
              <div className="px-6 pb-3 landscape-phone:px-5 landscape-phone:pb-2">
                <DialogHead title={section.name} />
              </div>
              {inside}
            </div>
          </div>
        )}
      </GlassDialogContent>
    </GlassDialog>
  )
}
