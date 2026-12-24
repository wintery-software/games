// Friends: accounts of the site, whatever they play. The server keeps them (worker/friends.ts); a page is told all of an
// account's own at once.

/** An account as its friends see it: `name` may change, `username` never does. */
export type Friend = { id: string; username: string; name: string }

export type FriendsNow = {
  friends: Friend[]
  /** Those who have asked the account, and those it has asked, not answered yet. */
  asking: Friend[]
  asked: Friend[]
}
export const NO_FRIENDS: FriendsNow = { friends: [], asking: [], asked: [] }

/** So many friends an account may have, those it has asked counted. */
export const FRIENDS_MAX = 100

/** Whom to ask: by their username, as it is typed, or, where they are seen, by their id. */
export type Whom = { username: string } | { id: string }
/** Why one cannot be asked: there is no such account; it is one's own; friends already; asked already; as many as may be; or not now. */
export type FriendNo = 'unknown' | 'self' | 'already' | 'asked' | 'full' | 'later'

/** What else is done with another: their asking accepted; an asking, theirs or one's own, taken away; friends no more. */
export const FRIEND_ACTS = ['accept', 'drop', 'remove'] as const
export type FriendAct = (typeof FRIEND_ACTS)[number]
