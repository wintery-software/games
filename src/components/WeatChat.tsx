import { type FormEvent, type KeyboardEvent as KeyPress, type Ref, useCallback, useEffect, useRef, useState } from 'react'
import { BubbleChatIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { cn } from 'cn'

import { ACCENT, CHOSEN } from '@/components/accent'
import { DialogHead } from '@/components/DialogHead'
import { GlassButton, GlassButtonGroup, GlassButtonGroupItem, GlassDialogContent, GlassDialogFooter, GlassInput } from '@/components/kit'
import { notify } from '@/components/status'
import { type Channel, CHANNEL_NAMES, CHANNELS, CHAT_BURST, CHAT_EVERY_S, CHAT_MAX, cleanText, isChannel, Pace, TOO_OFTEN } from '@/weat/chat'
import type { Play, Said } from '@/weat/play'
import { BODY, CONTROL, GROUND, NOTE, PANEL_SMALL } from '@/weat/style'
import { TEAM_MAX, type TeamNow } from '@/weat/teams'

// What players say to one another in Weat (weat/chat.ts), in the corner at the lower left: the last lines, which go
// out of sight by themselves, and, opened (Enter, or its button), the field to write in and all the lines there are.
// Over it, who asks the player into their team; and the team itself (weat/teams.ts), in a dialog.

type Line = Said & { key: number; at: number }

/** So many lines are kept; unopened, those of so long ago are shown again beside a new one, and all go out of sight so long after the last (ms). */
const KEPT_LINES = 100
const RECENT_MS = 60_000
const SHOWN_MS = 10_000
const CHANNEL_KEY = 'games:weat-chat-channel'
export const CHANNEL_COLOURS: Record<Channel, string> = { team: 'text-sky-300', near: 'text-emerald-300', city: 'text-amber-300' }
const PANE = `${CONTROL} ${GROUND} text-[13px] leading-5`

let keys = 0

/** What has been said, and whether the field is open. */
export function useChat() {
  const [lines, setLines] = useState<Line[]>([])
  const [isOpen, setIsOpen] = useState(false)
  const hear = useCallback((m: Said) => setLines((was) => [...was.slice(1 - KEPT_LINES), { ...m, key: keys++, at: Date.now() }]), [])
  return { lines, isOpen, setIsOpen, hear }
}

export function ChatButton({ onOpen, className }: { onOpen: () => void; className?: string }) {
  return (
    <GlassButton size="lg" aria-label="聊天" aria-keyshortcuts="Enter" className={cn('w-12 !px-0', className)} onClick={onOpen}>
      <HugeiconsIcon icon={BubbleChatIcon} />
    </GlassButton>
  )
}

function keptChannel(): Channel {
  try {
    const kept = localStorage.getItem(CHANNEL_KEY)
    if (isChannel(kept)) return kept
  } catch {
    // (No storage: as the first time.)
  }
  return 'near'
}

export function Chat({ play, lines, isOpen, onClose, team, isUp, isHidden, onTeam, className }: { play: Play; lines: Line[]; isOpen: boolean; onClose: () => void; team: TeamNow; /** The link is up: what is written now is heard. */ isUp: boolean; isHidden: boolean; onTeam: () => void; className: string }) {
  const [chosen, setChosen] = useState(keptChannel)
  const [text, setText] = useState('')
  const field = useRef<HTMLInputElement>(null)
  const pace = useRef<Pace>(null)
  const hasTeam = team.members.length > 0
  const open = CHANNELS.filter((c) => c !== 'team' || hasTeam)
  // (Out of the team, near; in one again, the team's once more.)
  const channel = open.includes(chosen) ? chosen : 'near'
  const choose = (c: Channel) => {
    setChosen(c)
    try {
      localStorage.setItem(CHANNEL_KEY, c)
    } catch {
      // (Not kept.)
    }
  }

  // The last lines, for a while.
  const [isFresh, setIsFresh] = useState(false)
  const last = lines.at(-1)
  useEffect(() => {
    if (!last || isOpen) return
    setIsFresh(true)
    const t = setTimeout(() => setIsFresh(false), SHOWN_MS)
    return () => clearTimeout(t)
  }, [last, isOpen])

  // The keys held as it opens (the player runs on as they press Enter) write nothing.
  const pressed = useRef(new Set<string>())
  useEffect(() => {
    if (!isOpen) return
    pressed.current.clear()
    play.letGo()
  }, [isOpen, play])
  // A press anywhere else gives the keys back to the player: the stick's and the buttons' too, which leave the focus where it is.
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!isOpen) return
    const onDown = (e: PointerEvent) => void (box.current?.contains(e.target as Node) || onClose())
    addEventListener('pointerdown', onDown, true)
    return () => removeEventListener('pointerdown', onDown, true)
  }, [isOpen, onClose])

  const send = (e?: FormEvent) => {
    e?.preventDefault()
    const said = cleanText(text)
    if (said) {
      // (Kept, to be sent once it can be.)
      if (!isUp) return
      if (!(pace.current ??= new Pace(CHAT_BURST, CHAT_EVERY_S)).take(performance.now() / 1000)) return notify(TOO_OFTEN)
      play.say(channel, said)
    }
    setText('')
    onClose()
  }
  const onKeyDown = (e: KeyPress<HTMLInputElement>) => {
    // (The keys of an input method choosing its characters are its own; 229 is Safari's word for them.)
    if (e.nativeEvent.isComposing || e.keyCode === 229) return
    if (e.repeat && !pressed.current.has(e.code)) return e.preventDefault()
    pressed.current.add(e.code)
    if (e.key === 'Enter') {
      e.preventDefault()
      if (!e.repeat) send()
    } else if (e.key === 'Escape') {
      e.preventDefault()
      setText('')
      onClose()
    } else if (e.key === 'Tab') {
      e.preventDefault()
      choose(open[(open.indexOf(channel) + (e.shiftKey ? open.length - 1 : 1)) % open.length])
    }
  }

  const invite = team.invites[0]
  const shown = isOpen ? lines : lines.filter((l) => l.at > (last?.at ?? 0) - RECENT_MS)
  // (Over the room where a thumb calls the stick up, whose touches the lines let through.)
  return (
    <div ref={box} inert={isHidden} className={cn('pointer-events-none fixed z-30 flex flex-col items-start gap-2 transition-opacity duration-500 ease-out inert:opacity-0', className)}>
      {invite && (
        <div role="alertdialog" aria-label="组队邀请" className={cn(PANE, 'pointer-events-auto flex max-w-full items-center gap-2 py-1.5 pr-1.5 pl-3')}>
          <span className="min-w-0 truncate">{invite.name}</span>
          <span className="shrink-0">邀请组队</span>
          <GlassButton className="ml-1 shrink-0" onClick={() => play.answer(invite.id, false)}>
            拒绝
          </GlassButton>
          <GlassButton material="tinted" className={cn('shrink-0', ACCENT)} onClick={() => play.answer(invite.id, true)}>
            接受
          </GlassButton>
        </div>
      )}
      {isOpen ? (
        // (A press on anything of it but the field leaves the field its focus: losing it closes it.)
        <form
          data-chat=""
          aria-label="聊天"
          onSubmit={send}
          onMouseDown={(e) => !(e.target as HTMLElement).closest('input') && e.preventDefault()}
          onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && document.hasFocus() && onClose()}
          className={cn(PANE, 'pointer-events-auto flex w-full flex-col gap-2 p-2')}
        >
          {shown.length > 0 && <Lines lines={shown} className="max-h-40 flex-col-reverse overflow-y-auto overscroll-contain px-1 landscape-phone:max-h-20" />}
          <div className="flex flex-col gap-2 landscape-phone:flex-row">
            <div className="flex items-center gap-2">
              <GlassButtonGroup aria-label="频道" className="grid min-w-36 flex-1 grid-cols-3">
                {CHANNELS.map((c) => (
                  <GlassButtonGroupItem key={c} tabIndex={-1} aria-pressed={c === channel} disabled={!open.includes(c)} className={cn('w-full', c === channel ? CHOSEN : CHANNEL_COLOURS[c])} onClick={() => choose(c)}>
                    {CHANNEL_NAMES[c]}
                  </GlassButtonGroupItem>
                ))}
              </GlassButtonGroup>
              <GlassButton tabIndex={-1} aria-keyshortcuts="T" onClick={onTeam}>
                组队
              </GlassButton>
            </div>
            <GlassInput
              ref={field as Ref<HTMLInputElement>}
              autoFocus
              aria-label={`发送至${CHANNEL_NAMES[channel]}频道`}
              className="min-w-0 flex-1"
              value={text}
              maxLength={CHAT_MAX}
              enterKeyHint="send"
              autoComplete="off"
              onValueChange={setText}
              onKeyDown={onKeyDown}
            />
          </div>
        </form>
      ) : (
        shown.length > 0 && <Lines lines={shown} className={cn(PANE, 'max-h-32 max-w-full flex-col-reverse overflow-hidden px-3 py-1.5 transition-opacity duration-500 landscape-phone:max-h-18', !isFresh && 'opacity-0')} />
      )}
    </div>
  )
}

/** The newest at the foot, and in sight. (Laid out from the foot up, a box keeps its place there as lines come.) */
function Lines({ lines, className }: { lines: Line[]; className: string }) {
  return (
    <div className={cn('flex', className)}>
      <ol role="log" className="flex flex-col">
        {lines.map((l) => (
          <li key={l.key} className="[overflow-wrap:anywhere]">
            <span className={CHANNEL_COLOURS[l.channel]}>
              [{CHANNEL_NAMES[l.channel]}] {l.name}
            </span>
            {l.id === null ? ' ' : '：'}
            {l.text}
          </li>
        ))}
      </ol>
    </div>
  )
}

/** The player's team, and everyone else in the world, to be asked into it. */
export function TeamDialog({ play, team, others }: { play: Play; team: TeamNow; others: { id: string; name: string }[] }) {
  const { members, asked, invites } = team
  const rest = others.filter((o) => !members.some((m) => m.id === o.id))
  const isFull = members.length >= TEAM_MAX
  return (
    <GlassDialogContent className={cn(PANEL_SMALL, 'flex max-h-[82dvh] flex-col landscape-phone:max-h-[calc(100dvh-1rem)]')}>
      <DialogHead title="队伍" />
      <div className="flex min-h-0 flex-col gap-4 overflow-y-auto overscroll-contain">
        {members.length > 0 && (
          <People title={`队员 ${members.length} / ${TEAM_MAX}`}>
            {members.map((m) => (
              <Person key={m.id} name={m.name}>
                {!m.isHere && <span className={NOTE}>离线</span>}
              </Person>
            ))}
          </People>
        )}
        <People title="在线玩家">
          {rest.length ? (
            rest.map((o) => (
              <Person key={o.id} name={o.name}>
                {invites.some((i) => i.id === o.id) ? (
                  <GlassButton material="tinted" className={ACCENT} onClick={() => play.answer(o.id, true)}>
                    接受邀请
                  </GlassButton>
                ) : (
                  <GlassButton disabled={isFull || asked.includes(o.id)} onClick={() => play.invite(o.id)}>
                    {asked.includes(o.id) ? '已邀请' : '邀请'}
                  </GlassButton>
                )}
              </Person>
            ))
          ) : (
            <li className={cn(BODY, 'text-muted-foreground')}>暂无</li>
          )}
        </People>
      </div>
      {members.length > 0 && (
        <GlassDialogFooter>
          <GlassButton className="text-destructive" onClick={() => play.quitTeam()}>
            退出队伍
          </GlassButton>
        </GlassDialogFooter>
      )}
    </GlassDialogContent>
  )
}

function People({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-1.5">
      <h3 className={NOTE}>{title}</h3>
      <ul className="flex flex-col gap-2">{children}</ul>
    </section>
  )
}

function Person({ name, children }: { name: string; children: React.ReactNode }) {
  return (
    <li className={cn(BODY, 'flex min-h-10 items-center justify-between gap-3')}>
      <span className="min-w-0 truncate">{name}</span>
      {children}
    </li>
  )
}
