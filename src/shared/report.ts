// A player's report of a problem met in a game (遇到问题, GameBase): what kind of problem it is, in their words, and
// what the page knew then (the device, how smoothly it drew, the game and where in it the player was). Sent to
// the worker (worker/reports.ts), kept in D1 and read on the reports screen (Reports.tsx).

/** The kinds of problem a player picks from, by their key: each a button under the box, in this order. */
export const REPORT_KINDS = {
  lag: '游戏卡顿',
  controls: '操作不灵敏',
  picture: '画面异常',
  sound: '声音异常',
  connection: '连接中断',
  progress: '进度丢失',
} as const

export type ReportKind = keyof typeof REPORT_KINDS

export const REPORT_KIND_KEYS = Object.keys(REPORT_KINDS) as ReportKind[]

/** The kinds every game offers; the others only a game that has them (`ReportPlace.kinds`). */
export const COMMON_REPORT_KINDS: readonly ReportKind[] = ['lag', 'controls', 'picture', 'sound']

/** The most characters in the player's own words. */
export const REPORT_TEXT_MAX = 500
/** The most a report may weigh as sent (bytes): what the page knew is cut short to fit well under it. */
export const REPORT_BYTES_MAX = 32_000
/** Reports in a page of the admin screen's list. */
export const REPORTS_PAGE = 50
/** The most reports one account may send in a day. */
export const REPORTS_A_DAY_MAX = 30

/** How smoothly the page drew in the seconds before the report: its frames' times (ms). */
export type Frames = { count: number; overMs: number; medianMs: number; p95Ms: number; worstMs: number; over50Ms: number }

/** What a report carries besides the player's words: each part as the page gathered it (reportFacts.ts). */
export type ReportFacts = {
  /** The game's screen, its room's code, and what the game says of where the player is (`ReportPlace.about`). */
  game: Record<string, unknown>
  device: Record<string, unknown>
  settings: Record<string, unknown>
  frames: Frames | null
  /** The page's last errors, newest last. */
  errors: { message: string; atMs: number }[]
}

/** A report as the page sends it. */
export type ReportSent = { screen: string; kinds: ReportKind[]; text: string; facts: ReportFacts }

/** What Cloudflare knew of the network a report came from (request.cf), as kept. */
export type Network = {
  country?: string
  region?: string
  city?: string
  asn?: number
  asOrganization?: string
  /** The Cloudflare data centre it reached, by its airport code. */
  colo?: string
  httpProtocol?: string
  clientTcpRtt?: number
}

/** A report as the reports screen reads it. */
export type ReportRead = ReportSent & { id: number; user: { id: string; name: string }; ip: string | null; network: Network; createdAt: number; isDone: boolean }

/** The kinds sent, as kept: the known ones, each once, in their order. */
export function kindsOf(raw: unknown): ReportKind[] {
  if (!Array.isArray(raw)) return []
  return REPORT_KIND_KEYS.filter((k) => raw.includes(k))
}

/** The player's words as kept: no control characters but new lines, trimmed, at most REPORT_TEXT_MAX characters. */
export function textOf(raw: unknown) {
  if (typeof raw !== 'string') return ''
  // eslint-disable-next-line no-control-regex
  return [...raw.replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, '').trim()].slice(0, REPORT_TEXT_MAX).join('')
}
