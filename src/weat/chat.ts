// What players say to one another: the channels, what a message may be, and how often one may speak. The page and the
// server go by the same; who hears it only the server decides (`Chat`), and only they are sent it.

import { said } from '../i18n/keys'
import type { FromWorld } from './net'

export const CHANNELS = ['team', 'near', 'city'] as const
export type Channel = (typeof CHANNELS)[number]
/** `team`: one's team, wherever they are; `near`: whoever is within `nearR` (alliance.ts); `city`: everyone in the area. */
export const isChannel = (v: unknown): v is Channel => CHANNELS.includes(v as Channel)

/** The longest message (characters). */
export const CHAT_MAX = 100
/** So many messages at once, and then one more every so often (s). */
export const CHAT_BURST = 4
export const CHAT_EVERY_S = 2
/** The server lets one more through: the page's messages come in no even time. */
const SLACK = 1

/** What is not to be seen, or turns the text round it about. (The joiner of emoji stays.) */
const UNSEEN = /[\p{Cc}\p{Zl}\p{Zp}\u00ad\u061c\u115f\u1160\u200b\u200c\u200e\u200f\u202a-\u202e\u2060-\u206f\u3164\ufeff\uffa0]/gu
const SEEN = /[^\s\p{M}\u200d]/u

/** A message as it is said: one line, nothing unseen in it, no longer than may be; empty: there is nothing to say. */
export function cleanText(text: string) {
  const line = text.normalize('NFC').replace(/\s+/gu, ' ').replace(UNSEEN, '').trim()
  return SEEN.test(line) ? [...line].slice(0, CHAT_MAX).join('').trim() : ''
}

/** How often something may be done: `burst` times at once, and once more every `everyS`. */
export class Pace {
  private left: number
  private at = -Infinity
  constructor(
    private burst: number,
    private everyS: number,
  ) {
    this.left = burst
  }
  /** Whether it may be done now (s, of any clock that goes on); if so, it is counted. */
  take(now: number) {
    this.left = Math.min(this.burst, this.left + Math.max(0, now - this.at) / this.everyS)
    this.at = now
    if (this.left < 1) return false
    this.left--
    return true
  }
}

type Speaker = { id: string; name: string; x: number; z: number; /** In a room: where its door is on the land. */ inside: { out: { x: number; z: number } } | null }
type Host<P extends Speaker> = {
  players: ReadonlyMap<string, P>
  /** Whether both are in one team. */
  isMate: (a: string, b: string) => boolean
  /** Whether an admin has silenced them for now. */
  isMuted: (id: string) => boolean
  time: () => number
  say: (to: string, msg: FromWorld) => void
  /** How far off one is still near (m, over the ground). */
  nearR: () => number
}

/** The server's part. */
export class Chat<P extends Speaker> {
  private paces = new Map<string, Pace>()
  constructor(private host: Host<P>) {}

  hear(p: P, channel: unknown, text: unknown) {
    // (Only the beginning of a text far too long is looked at.)
    const line = isChannel(channel) && typeof text === 'string' && cleanText(text.slice(0, CHAT_MAX * 8))
    if (!line) return
    if (this.host.isMuted(p.id)) return this.host.say(p.id, { t: 'no', said: said('weat.no.muted') })
    if (channel === 'team' && !this.host.isMate(p.id, p.id)) return this.host.say(p.id, { t: 'no', said: said('weat.no.noTeam') })
    if (!this.paces.has(p.id)) this.paces.set(p.id, new Pace(CHAT_BURST + SLACK, CHAT_EVERY_S))
    if (!this.paces.get(p.id)!.take(this.host.time())) return this.host.say(p.id, { t: 'no', said: said('weat.no.chatTooOften') })
    for (const q of this.host.players.values()) if (this.isHeard(channel as Channel, p, q)) this.host.say(q.id, { t: 'chat', channel: channel as Channel, id: p.id, name: p.name, text: line })
  }
  private isHeard(channel: Channel, p: P, q: P) {
    if (channel === 'city' || p === q) return true
    if (channel === 'team') return this.host.isMate(p.id, q.id)
    const [a, b] = [p.inside?.out ?? p, q.inside?.out ?? q]
    return Math.hypot(a.x - b.x, a.z - b.z) <= this.host.nearR()
  }
  /** Those who are gone and have been silent long enough are forgotten: coming back at once gives no one more to say. */
  gone() {
    if (this.paces.size > this.host.players.size + 100) for (const id of this.paces.keys()) if (!this.host.players.has(id)) this.paces.delete(id)
  }
}
