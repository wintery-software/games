// Which page each player plays on: one at a time (the user's rule, 2026-12-23). A page opened, or 重新进入 pressed on
// it, takes the player over from wherever they played before; one that comes back by itself (after a drop, or a refresh)
// is let in only if none has taken them over since, so that two devices never push each other out in turns.

/** A page's name for itself, as it says in the address of its socket (`Play.pageId` in src/weat/play.ts). */
const isPage = (page: string | null): page is string => !!page && /^[a-z0-9-]{1,40}$/i.test(page)

/** What a socket's address says of its page. (One that says nothing is of a version before there was this: a new page.) */
export function askedBy(url: string) {
  const asked = new URL(url).searchParams
  const page = asked.get('page')
  return isPage(page) ? { page, isBack: asked.has('back') } : { page: crypto.randomUUID() as string, isBack: false }
}

export class Pages<Socket> {
  private pages = new Map<string, string>()
  private sockets = new Map<string, Socket>()

  /**
   * The page on `socket` would have the player `id`; `last`: the page that last had them, as it was kept, should none be
   * known here. Whether it has them now, and the socket that had them until then.
   */
  take(id: string, { page, isBack }: { page: string; isBack: boolean }, socket: Socket, last?: string): { isLet: boolean; old?: Socket } {
    const had = this.pages.get(id) ?? last
    if (isBack && had !== undefined && had !== page) return { isLet: false }
    const old = this.sockets.get(id)
    this.pages.set(id, page)
    this.sockets.set(id, socket)
    return { isLet: true, old }
  }
  /** Whether the player is on that socket: another's word is not theirs any more. */
  isOn(id: string, socket: Socket) {
    return this.sockets.get(id) === socket
  }
  socketOf = (id: string) => this.sockets.get(id)
  /** That socket is closed; whether the player was on it, and so is gone. */
  close(id: string, socket: Socket) {
    return this.isOn(id, socket) && this.sockets.delete(id)
  }
}
