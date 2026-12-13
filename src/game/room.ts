// The page's end of an online room: who this player is, and a WebSocket that comes back when it drops.

import { account } from '@/components/account'

import type { FromRoom, ToRoom } from './net'

/** This player's id: their account's (the server knows it by the sign-in cookie, worker/auth.ts). */
export function userId() {
  return account()?.id ?? ''
}

/** The room this player last sat in, so the online game can take them back to it. */
export const lastRoom = {
  get: () => localStorage.getItem('games:room'),
  set: (code: string) => localStorage.setItem('games:room', code),
  clear: () => localStorage.removeItem('games:room'),
}

/** The room this player should go back to instead of making a new one, if any. */
export async function roomToGoBackTo(): Promise<string | null> {
  const code = lastRoom.get()
  if (!code) return null
  try {
    const res = await fetch(`/api/rooms/${code}`)
    if (res.ok && ((await res.json()) as { back: boolean }).back) return code
  } catch {
    return null
  }
  lastRoom.clear()
  return null
}

/** Makes a room with a shot clock of `clock` seconds (0: none), and the lines after contact shown or not. */
export async function createRoom(clock: number, assist: boolean): Promise<string> {
  const res = await fetch('/api/rooms', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ clock, assist }) })
  if (!res.ok) throw new Error(`room: ${res.status}`)
  return ((await res.json()) as { code: string }).code
}

/** A WebSocket to a room (eight-ball's, by default) or a blackjack table (`base` '/api/tables', with its own messages). */
export class RoomLink<In extends { t: string } = FromRoom, Out = ToRoom> {
  private ws: WebSocket | null = null
  private retry = 0
  private timer = 0
  private closed = false
  /** The room said no for good (no such room, full, or this player opened it elsewhere), or it was ended. */
  private refused = false

  constructor(
    private code: string,
    private id: string,
    private on: (m: In) => void,
    private onLink: (up: boolean) => void,
    private base = '/api/rooms',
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

  /** Back on the network or back on the page: try again straight away. */
  private now = () => {
    if (document.visibilityState === 'visible' && !this.ws && !this.closed && !this.refused) {
      clearTimeout(this.timer)
      this.open()
    }
  }

  private open() {
    const url = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}${this.base}/${this.code}/ws`
    const ws = new WebSocket(url)
    this.ws = ws
    ws.onopen = () => {
      this.retry = 0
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
      this.timer = window.setTimeout(() => this.open(), Math.min(5000, 400 * 2 ** this.retry++))
    }
  }
}
