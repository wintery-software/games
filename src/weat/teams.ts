// Teams, on the server: who is with whom. Anyone may ask anyone who has no team; a yes makes a team of the two, or
// brings them into the one there is. It lasts while its players are gone, and ends once only one is left in it.
// Part of the world (game.ts), which asks it whether two are mates: they do not hurt one another, and hear each other
// wherever they are (chat.ts).

import { said, type Key, type Said } from '../i18n/keys'
import type { FromWorld, ToWorld } from './net'

export const TEAM_MAX = 4
/** An invitation stands for so long, and after a no none comes from the same player for so long (s). */
export const INVITE_S = 60
const REFUSED_S = 60
/** One gone for so long is out of the team (ms). */
const GONE_MS = 24 * 3600_000

type Member = { id: string; name: string; /** When they went (ms); null: they are here. */ goneAt: number | null }
export type Team = { id: string; members: Member[] }
type Invite = { by: string; to: string; until: number }

/** What a player is told of it: all of it, each time some of it changes. */
export type TeamNow = {
  /** The team, the player too; none: they have no team. */
  members: { id: string; name: string; isHere: boolean }[]
  /** Those the player has asked, and who have not answered yet. */
  asked: string[]
  /** Those who have asked the player. */
  invites: { id: string; name: string }[]
}
export const NO_TEAM: TeamNow = { members: [], asked: [], invites: [] }

type Host = {
  players: ReadonlyMap<string, { id: string; name: string }>
  /** The world's own time (s), and the earth's (ms). */
  time: () => number
  now: () => number
  newId: () => string
  say: (to: string, msg: FromWorld) => void
  /** This team is another, or gone: to be kept so. */
  keep: (id: string) => void
}

export class Teams {
  readonly all = new Map<string, Team>()
  private of = new Map<string, Team>()
  private invites: Invite[] = []
  /** Until when one is not to ask another again (`by>to`). */
  private refused = new Map<string, number>()

  constructor(
    kept: Team[],
    private host: Host,
  ) {
    for (const team of kept) {
      // (The world stopped with someone in it: they went then, or thereabouts.)
      for (const m of team.members) m.goneAt ??= host.now()
      this.all.set(team.id, team)
      for (const m of team.members) this.of.set(m.id, team)
    }
  }

  /** The others of their team who are here. */
  matesOf = (id: string) => (this.of.get(id)?.members ?? []).filter((m) => m.id !== id && m.goneAt === null).map((m) => m.id)
  /** Whether both are in one team; of one and the same, whether they have any. */
  isMate = (a: string, b: string) => {
    const team = this.of.get(a)
    return !!team && team === this.of.get(b)
  }

  hear(p: { id: string; name: string }, m: Extract<ToWorld, { t: 'invite' | 'answer' | 'quitTeam' }>) {
    if (m.t === 'invite') this.invite(p, String(m.id))
    else if (m.t === 'answer') this.answer(p, String(m.id), m.isYes === true)
    else this.quit(p.id)
  }

  /** A player is here (again). */
  came(p: { id: string; name: string }) {
    const team = this.of.get(p.id)
    const me = team?.members.find((m) => m.id === p.id)
    if (!team || !me) return this.tell(p.id)
    Object.assign(me, { name: p.name, goneAt: null })
    this.changed(team)
  }
  /** (Called once they are no longer among the players.) */
  went(id: string) {
    this.unask((i) => i.by === id || i.to === id)
    const team = this.of.get(id)
    if (!team) return
    team.members.find((m) => m.id === id)!.goneAt = this.host.now()
    this.changed(team)
  }
  /** Invitations no one has answered are over. */
  tick() {
    if (this.invites.some((i) => i.until <= this.host.time())) this.unask((i) => i.until <= this.host.time())
  }

  private invite(p: { id: string; name: string }, to: string) {
    const other = this.host.players.get(to)
    if (!other || to === p.id || this.isMate(p.id, to) || this.invites.some((i) => i.by === p.id && i.to === to)) return
    const no = (key: Key) => this.host.say(p.id, { t: 'no', said: [key] })
    this.prune(this.of.get(p.id))
    this.prune(this.of.get(to))
    if (this.of.has(to)) return no('weat.no.theyHaveTeam')
    if (this.isFull(p.id)) return no('weat.no.teamFull')
    const key = `${p.id}>${to}`
    if ((this.refused.get(key) ?? 0) > this.host.time()) return no('weat.no.justRefused')
    this.refused.delete(key)
    this.invites.push({ by: p.id, to, until: this.host.time() + INVITE_S })
    this.tell(p.id)
    this.tell(to)
  }
  private answer(p: { id: string; name: string }, by: string, isYes: boolean) {
    const other = this.host.players.get(by)
    if (!other || !this.invites.some((i) => i.by === by && i.to === p.id)) return
    this.unask((i) => i.by === by && i.to === p.id)
    if (!isYes) {
      this.refused.set(`${by}>${p.id}`, this.host.time() + REFUSED_S)
      if (this.refused.size > 500) for (const [k, until] of this.refused) if (until <= this.host.time()) this.refused.delete(k)
      return this.host.say(by, { t: 'no', said: said('weat.no.refused', { name: p.name }) })
    }
    const no = (key: Key) => this.host.say(p.id, { t: 'no', said: [key] })
    if (this.of.has(p.id)) return no('weat.no.leaveTeamFirst')
    if (this.isFull(by)) return no('weat.no.teamFull')
    const team = this.of.get(by) ?? this.make(other)
    team.members.push({ id: p.id, name: p.name, goneAt: null })
    this.of.set(p.id, team)
    // (No one else need ask them, nor they, who are in a team, whoever is by now.)
    this.unask((i) => i.to === p.id || (i.by === by && this.isMate(by, i.to)))
    this.changed(team)
    this.note(team, said('weat.note.joined', { name: p.name }))
  }
  private quit(id: string) {
    const team = this.of.get(id)
    if (!team) return
    this.note(team, said('weat.note.left', { name: team.members.find((m) => m.id === id)!.name }))
    this.leave(team, [id])
  }

  private make(p: { id: string; name: string }) {
    const team: Team = { id: this.host.newId(), members: [{ id: p.id, name: p.name, goneAt: null }] }
    this.all.set(team.id, team)
    this.of.set(p.id, team)
    // (Whoever had asked them has no answer to wait for.)
    this.unask((i) => i.to === p.id)
    return team
  }
  private leave(team: Team, ids: string[]) {
    team.members = team.members.filter((m) => !ids.includes(m.id))
    const out = [...ids]
    if (team.members.length < 2) out.push(...team.members.splice(0).map((m) => m.id))
    for (const id of out) this.of.delete(id)
    if (!team.members.length) this.all.delete(team.id)
    this.changed(team)
    for (const id of out) this.tell(id)
  }
  /** Those gone too long are let go of. */
  private prune(team?: Team) {
    const gone = team?.members.filter((m) => m.goneAt !== null && this.host.now() - m.goneAt > GONE_MS).map((m) => m.id)
    if (gone?.length) this.leave(team!, gone)
  }
  private isFull = (id: string) => (this.of.get(id)?.members.length ?? 0) >= TEAM_MAX
  private unask(which: (i: Invite) => boolean) {
    const over = this.invites.filter(which)
    this.invites = this.invites.filter((i) => !over.includes(i))
    for (const id of new Set(over.flatMap((i) => [i.by, i.to]))) this.tell(id)
  }
  private changed(team: Team) {
    this.host.keep(team.id)
    for (const m of team.members) this.tell(m.id)
  }
  /** Said in the team's own channel. */
  private note(team: Team, said: Said) {
    for (const m of team.members) if (this.host.players.has(m.id)) this.host.say(m.id, { t: 'note', channel: 'team', said })
  }
  private tell(id: string) {
    if (!this.host.players.has(id)) return
    const { invites } = this
    this.host.say(id, {
      t: 'team',
      members: (this.of.get(id)?.members ?? []).map((m) => ({ id: m.id, name: m.name, isHere: m.goneAt === null })),
      asked: invites.filter((i) => i.by === id).map((i) => i.to),
      invites: invites.filter((i) => i.to === id).map((i) => ({ id: i.by, name: this.host.players.get(i.by)!.name })),
    })
  }
}
