// The page's end of every game's online rooms: who this player is, the room they last sat in, making one, and a
// WebSocket that comes back when it drops. Each game's room on the server is at /api/<game> (worker/index.ts).

import { account } from '@/components/account'
import { PROTOCOL } from '@/config/protocol'
import { linkBack, linkRefused } from '@/shared/newVersion'

/** This player's id: their account's (the server knows it by the sign-in cookie, worker/auth.ts). */
export function userId() {
  return account()?.id ?? ''
}

/** A game's online rooms, at `api` (as '/api/blackjack'). */
export type OnlineGame = {
  api: string
  /** The room this player last sat in, kept in this browser, so the game can take them back to it. */
  last: { get(): string | null; set(code: string): void; clear(): void }
  /** Whether this player still has a seat in the room `code`. */
  isBack(code: string): Promise<boolean>
  /** The room this player still has a seat in, to go back to instead of making a new one, if any. */
  toGoBackTo(): Promise<string | null>
  /** Makes a room (with what the game asks of it) and answers its code. */
  create(body?: object): Promise<string>
}

/** A game's online rooms at `api`, the last one kept under `key` (`was`: the key it was kept under before). */
export function onlineGame(api: string, key: string, was?: string): OnlineGame {
  const last = {
    get: () => localStorage.getItem(key) ?? (was ? localStorage.getItem(was) : null),
    set: (code: string) => localStorage.setItem(key, code),
    clear: () => {
      localStorage.removeItem(key)
      if (was) localStorage.removeItem(was)
    },
  }
  return {
    api,
    last,
    async isBack(code) {
      const res = await fetch(`${api}/${code}`)
      return res.ok && ((await res.json()) as { back: boolean }).back
    },
    async toGoBackTo() {
      const code = last.get()
      if (!code) return null
      try {
        if (await this.isBack(code)) return code
      } catch {
        return null
      }
      last.clear()
      return null
    },
    async create(body) {
      const res = await fetch(api, { method: 'POST', ...(body && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }) })
      if (!res.ok) throw new Error(`${api}: ${res.status}`)
      return ((await res.json()) as { code: string }).code
    },
  }
}

/** A WebSocket to one of a game's rooms (`api`: the game's, as OnlineGame's), saying `Out` and hearing `In`. */
export class Link<In extends { t: string }, Out> {
  private ws: WebSocket | null = null
  private retry = 0
  private timer = 0
  private closed = false
  /** It has been up. */
  private wasUp = false
  /** The room said no for good (no such room, full, or this player opened it elsewhere), or it was ended. */
  private refused = false

  constructor(
    private api: string,
    private code: string,
    private on: (m: In) => void,
    private onLink: (up: boolean) => void,
    /** Said to the room as it is joined (`?bring=…`). */
    private query: string | (() => string) = '',
  ) {
    this.open()
    addEventListener('online', this.now)
    document.addEventListener('visibilitychange', this.now)
  }

  send(m: Out) {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(m))
  }

  close() {
    this.closed = true
    clearTimeout(this.timer)
    removeEventListener('online', this.now)
    document.removeEventListener('visibilitychange', this.now)
    this.ws?.close()
  }

  /** The player would be let in after all, having been refused. */
  again() {
    if (!this.refused || this.closed) return
    this.refused = false
    this.wasUp = false
    clearTimeout(this.timer)
    this.open()
  }

  /** Back on the network or back on the page: try again straight away. */
  private now = () => {
    if (document.visibilityState === 'visible' && !this.ws && !this.closed && !this.refused) {
      clearTimeout(this.timer)
      this.open()
    }
  }

  private open() {
    const query = typeof this.query === 'string' ? this.query : this.query()
    const url = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}${this.api}/${this.code}/ws${query}${query ? '&' : '?'}protocol=${PROTOCOL}`
    const ws = new WebSocket(url)
    this.ws = ws
    let isUp = false
    ws.onopen = () => {
      this.retry = 0
      isUp = true
      if (this.wasUp) linkBack()
      this.wasUp = true
      this.onLink(true)
    }
    ws.onmessage = (e) => {
      // (A socket let go of, or replaced: what it still brings is no longer this page's.)
      if (this.closed || this.ws !== ws) return
      const m = JSON.parse(e.data) as In
      if (m.t === 'error' || m.t === 'ended') this.refused = true
      this.on(m)
    }
    ws.onclose = () => {
      if (this.ws !== ws) return
      this.ws = null
      if (this.closed || this.refused) return
      this.onLink(false)
      if (!isUp) linkRefused()
      this.timer = window.setTimeout(() => this.open(), Math.min(5000, 400 * 2 ** this.retry++))
    }
  }
}
