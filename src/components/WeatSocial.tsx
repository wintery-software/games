import { type ReactNode, useState } from 'react'
import { revalidateLogic, useForm } from '@tanstack/react-form'
import { cn } from 'cn'
import * as z from 'zod'

import { ACCENT } from '@/components/accent'
import { useAccount } from '@/components/account'
import { USERNAME_SCHEMA } from '@/components/accountForm'
import { DialogHead } from '@/components/DialogHead'
import { GlassButton, GlassButtonGroup, GlassButtonGroupItem, GlassDialog, GlassDialogContent } from '@/components/kit'
import { notify } from '@/components/status'
import TextEntry from '@/components/TextEntry'
import { keepNoFocus, placeLook } from '@/components/weatPlace'
import { t } from '@/i18n'
import { USERNAME_MAX } from '@/shared/account'
import type { Friend, FriendsNow } from '@/shared/friends'
import type { Listed, Play } from '@/weat/play'
import { BODY, NOTE, PANEL_SMALL, VALUE } from '@/weat/style'
import { TEAM_MAX, type TeamNow } from '@/weat/teams'

// The player and others, in one window: their friends (shared/friends.ts), to be asked by username, answered, and let go of;
// and who is in the world now, to be asked into the team (weat/teams.ts), or to be friends.

const TABS = { friends: 'weat.friend.title', players: 'weat.team.players' } as const
export type SocialTab = keyof typeof TABS
type Props = { play: Play; /** The player's own. */ id: string; team: TeamNow; friends: FriendsNow; people: readonly Listed[] }

/** `tab`: the one open; null: the window is shut. */
export function SocialDialog({ tab, onTab, ...props }: Props & { tab: SocialTab | null; onTab: (tab: SocialTab | null) => void }) {
  const { user } = useAccount()
  return (
    <GlassDialog data-window="social" open={!!tab} onOpenChange={(is) => !is && onTab(null)}>
      {/* (No field takes the focus as it opens: the player may walk on.) */}
      <GlassDialogContent initialFocus={() => undefined} className={cn(PANEL_SMALL, 'flex max-h-[min(32rem,calc(100dvh-5rem))] flex-col gap-4 max-sm:overflow-y-auto max-sm:overscroll-contain landscape-phone:gap-3 landscape-phone:overflow-y-auto landscape-phone:overscroll-contain')}>
        <DialogHead title={t('weat.social.title')} note={user && <span className={cn(NOTE, 'truncate')}>{t.rich('weat.social.mine', { username: user.username })}</span>} />
        <GlassButtonGroup size="md" aria-label={t('weat.social.title')} className="flex w-full shrink-0">
          {(Object.keys(TABS) as SocialTab[]).map((of) => (
            <GlassButtonGroupItem key={of} aria-pressed={of === tab} className={cn('min-w-0 flex-1 !px-0', placeLook(of === tab))} onMouseDown={keepNoFocus} onClick={() => onTab(of)}>
              {t(TABS[of])}
            </GlassButtonGroupItem>
          ))}
        </GlassButtonGroup>
        {tab === 'players' ? <Players {...props} /> : <Friends {...props} />}
      </GlassDialogContent>
    </GlassDialog>
  )
}

/** It scrolls by itself; on a phone, where a window is low, all of the window does. */
const LIST = 'flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto overscroll-contain max-sm:flex-none max-sm:overflow-visible landscape-phone:flex-none landscape-phone:overflow-visible'

function Friends({ play, team, friends: { friends, asking, asked }, people }: Props) {
  /** The one they are asked about: whether to let go of them. */
  const [leaving, setLeaving] = useState<string | null>(null)
  const here = new Map(people.map((o) => [o.id, o]))
  const listed = [...friends.filter((o) => here.has(o.id)), ...friends.filter((o) => !here.has(o.id))]
  const button = (o: Friend, act: 'accept' | 'drop' | 'remove', name: string, className?: string) => (
    <GlassButton {...(act === 'accept' && { material: 'tinted' as const })} className={className} onMouseDown={keepNoFocus} onClick={() => (setLeaving(null), play.actOnFriend(o.id, act))}>
      {name}
    </GlassButton>
  )
  return (
    <>
      <AskForm play={play} />
      {listed.length + asking.length + asked.length > 0 ? (
        <ul className={LIST}>
          {asking.map((o) => (
            <Person key={o.id} name={o.name} username={o.username} note={t('weat.friend.asking')}>
              {button(o, 'drop', t('weat.friend.refuse'))}
              {button(o, 'accept', t('weat.friend.accept'), ACCENT)}
            </Person>
          ))}
          {listed.map((o) => {
            const now = here.get(o.id)
            return (
              <Person key={o.id} name={now?.name ?? o.name} username={o.username} note={now ? <Whereabouts of={now} /> : t('weat.team.offline')}>
                {leaving === o.id ? (
                  <>
                    <GlassButton onMouseDown={keepNoFocus} onClick={() => setLeaving(null)}>
                      {t('shared.do.cancel')}
                    </GlassButton>
                    {button(o, 'remove', t('weat.friend.removeSure'), 'text-destructive')}
                  </>
                ) : (
                  <>
                    {now && <InviteButton {...{ play, team }} id={o.id} />}
                    <GlassButton onMouseDown={keepNoFocus} onClick={() => setLeaving(o.id)}>
                      {t('weat.friend.remove')}
                    </GlassButton>
                  </>
                )}
              </Person>
            )
          })}
          {asked.map((o) => (
            <Person key={o.id} name={o.name} username={o.username} note={t('weat.friend.waiting')}>
              {button(o, 'drop', t('weat.friend.withdraw'))}
            </Person>
          ))}
        </ul>
      ) : (
        <p className={cn(BODY, 'text-muted-foreground py-4 text-center')}>{t('weat.friend.none')}</p>
      )}
    </>
  )
}

const SCHEMA = z.object({ username: USERNAME_SCHEMA })
function AskForm({ play }: { play: Play }) {
  const form = useForm({
    defaultValues: { username: '' },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: SCHEMA },
    onSubmit: async ({ value, formApi }) => {
      const no = await play.befriend({ username: value.username })
      if (no) return formApi.setErrorMap({ onDynamic: { fields: { username: { message: t(`weat.friend.no.${no}`) } } } })
      formApi.reset()
      // (The keys are the player's again.)
      ;(document.activeElement as HTMLElement | null)?.blur()
    },
  })
  return (
    <form
      noValidate
      className="shrink-0"
      onSubmit={(e) => {
        e.preventDefault()
        void form.handleSubmit()
      }}
    >
      <form.Field name="username">
        {(field) => (
          <TextEntry field={field} label={t('weat.friend.username')} maxLength={USERNAME_MAX} autoComplete="off">
            <form.Subscribe selector={(s) => s.isSubmitting}>
              {(busy) => (
                <GlassButton size="lg" material="tinted" type="submit" className={cn('shrink-0', ACCENT)} disabled={busy}>
                  {t('weat.friend.add')}
                </GlassButton>
              )}
            </form.Subscribe>
          </TextEntry>
        )}
      </form.Field>
    </form>
  )
}

/** Who is in the world: the player first and their team next; the others to be asked into it, or answered; and the way out of it. */
function Players({ play, id, team, friends, people }: Props) {
  const { members } = team
  const isOurs = (o: Listed) => o.id === id || members.some((m) => m.id === o.id)
  const listed = [...people.filter(isOurs), ...people.filter((o) => !isOurs(o))]
  const befriend = async (o: Listed) => {
    const no = await play.befriend({ id: o.id })
    if (no) notify(t(`weat.friend.no.${no}`))
  }
  return (
    <>
      <ul className={LIST}>
        {listed.map((o) => {
          const isAsked = friends.asked.some((f) => f.id === o.id)
          return (
            <Person key={o.id} name={o.name} note={<Whereabouts of={o} />}>
              {o.id !== id && !friends.friends.some((f) => f.id === o.id) && (
                <GlassButton disabled={isAsked} onMouseDown={keepNoFocus} onClick={() => void befriend(o)}>
                  {t(isAsked ? 'weat.friend.asked' : 'weat.friend.befriend')}
                </GlassButton>
              )}
              {!isOurs(o) && <InviteButton {...{ play, team }} id={o.id} />}
            </Person>
          )
        })}
      </ul>
      {members.length > 0 && (
        <GlassButton className="text-destructive w-full shrink-0" onMouseDown={keepNoFocus} onClick={() => play.quitTeam()}>
          {t('weat.team.leave')}
        </GlassButton>
      )}
    </>
  )
}

/** Into the team: one of it already has none. */
function InviteButton({ play, team: { members, asked, invites }, id }: { play: Play; team: TeamNow; id: string }) {
  if (members.some((m) => m.id === id)) return null
  if (invites.some((i) => i.id === id))
    return (
      <GlassButton material="tinted" className={ACCENT} onMouseDown={keepNoFocus} onClick={() => play.answer(id, true)}>
        {t('weat.team.accept')}
      </GlassButton>
    )
  const isAsked = asked.includes(id)
  return (
    <GlassButton disabled={isAsked || members.length >= TEAM_MAX} onMouseDown={keepNoFocus} onClick={() => play.invite(id)}>
      {t(isAsked ? 'weat.team.invited' : 'weat.team.invite')}
    </GlassButton>
  )
}

function Person({ name, username, note, children }: { name: string; username?: string; note: ReactNode; children: ReactNode }) {
  return (
    <li className={cn(BODY, 'flex min-h-10 items-center justify-between gap-3')}>
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="truncate leading-5">
          {name}
          {username && username !== name && <span className={cn(NOTE, 'ml-1.5')}>{username}</span>}
        </span>
        <span className={cn(NOTE, 'truncate')}>{note}</span>
      </span>
      <span className="flex shrink-0 gap-2">{children}</span>
    </li>
  )
}
/** The level and the city of one who is here. */
const Whereabouts = ({ of: { level, city } }: { of: Listed }) =>
  !!level && (
    <>
      {t.rich('weat.player.levelNow', { n: level })}
      {city && <> · <span className={VALUE}>{city}</span></>}
    </>
  )
