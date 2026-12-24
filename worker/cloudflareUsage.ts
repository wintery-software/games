// What the Cloudflare account has used of its quotas, and what Cloudflare tells of the object that runs Weat's world: asked
// of its GraphQL Analytics API (https://developers.cloudflare.com/analytics/graphql-api/) with a token that may read that alone
// (CLOUDFLARE_ANALYTICS_TOKEN: Account Analytics Read). It is some minutes behind, and so is asked for no more often.
//
// Each dataset is asked for by itself: one that does not answer leaves only its own figures untold.

import { type CloudflareUsage, type CloudWorld, HEAP_MOST, type Usage } from '../src/weat/performance'

export interface UsageEnv {
  ACCOUNT_ID: string
  CLOUDFLARE_ANALYTICS_TOKEN?: string
}

const URL = 'https://api.cloudflare.com/client/v4/graphql'
const WAIT_MS = 10_000
const ASK_AGAIN_MS = 5 * 60_000
/** After no answer, sooner. */
const AGAIN_MS = 20_000
const HOUR_MS = 3_600_000
const DAY_MS = 24 * HOUR_MS
/** So many WebSocket messages that come in are one request: https://developers.cloudflare.com/durable-objects/platform/pricing/ */
const MESSAGES_A_REQUEST = 20

type Row<D extends string, S extends string> = { dimensions: Record<D, string>; sum: Record<S, number> }
type Largest<D extends string, M extends string> = { dimensions: Record<D, string>; max: Record<M, number> }
class Refused extends Error {}

/** The rows of a dataset since then. */
async function ask<R>(env: UsageEnv, dataset: string, since: number, fields: string, filter = ''): Promise<R[]> {
  const query = `{ viewer { accounts(filter: { accountTag: "${env.ACCOUNT_ID}" }) { rows: ${dataset}(limit: 10000, filter: { datetime_geq: "${new Date(since).toISOString()}" ${filter} }) { ${fields} } } } }`
  const answer = await fetch(URL, { method: 'POST', headers: { Authorization: `Bearer ${env.CLOUDFLARE_ANALYTICS_TOKEN}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ query }), signal: AbortSignal.timeout(WAIT_MS) })
  if ([400, 401, 403].includes(answer.status)) throw new Refused(`${dataset}: ${answer.status}`)
  const { data, errors } = (await answer.json()) as { data?: { viewer: { accounts: { rows: R[] }[] } } | null; errors?: { message: string; extensions?: { code?: string } }[] | null }
  if (errors?.length) throw new (errors.some((e) => e.extensions?.code === 'authz') ? Refused : Error)(`${dataset}: ${errors[0].message}`)
  const account = data?.viewer.accounts[0]
  // (An account the token may not read is none.)
  if (!account) throw new Refused(`${dataset}: no account`)
  return account.rows
}

/** What rows by the hour come to: today's, and those of this hour and the one before. */
function usageOf<R extends { dimensions: { datetimeHour: string } }>(rows: readonly R[] | null, now: number, of: (row: R) => number): Usage | null {
  if (!rows) return null
  const since = (from: number) => rows.reduce((sum, r) => sum + (Date.parse(r.dimensions.datetimeHour) >= from ? of(r) : 0), 0)
  return { used: since(Math.floor(now / DAY_MS) * DAY_MS), lately: since(Math.floor(now / HOUR_MS) * HOUR_MS - HOUR_MS) }
}
/** The last size of each thing there is, all together. */
function stored<R extends { dimensions: { datetimeHour: string } }>(rows: readonly R[] | null, idOf: (row: R) => string, of: (row: R) => number): Usage | null {
  if (!rows) return null
  const last = new Map([...rows].sort((a, b) => a.dimensions.datetimeHour.localeCompare(b.dimensions.datetimeHour)).map((r) => [idOf(r), of(r)]))
  return { used: [...last.values()].reduce((sum, n) => sum + n, 0), lately: 0 }
}

async function read(env: UsageEnv, object: string, now: number): Promise<CloudflareUsage> {
  const since = Math.floor(now / HOUR_MS) * HOUR_MS - DAY_MS
  const troubles: unknown[] = []
  const got = <R>(rows: Promise<R[]>) => rows.catch((e) => (console.warn('cloudflare:', e), troubles.push(e), null))
  type Periodic = 'duration' | 'rowsRead' | 'rowsWritten' | 'inboundWebsocketMsgCount'
  type World = Row<'datetimeFifteenMinutes' | 'actorMemoryMb', 'cpuTime' | 'exceededMemoryErrors' | 'exceededCpuErrors' | 'fatalInternalErrors'> & { quantiles: { memoryUsageBytesP50: number }; max: { memoryUsageBytes: number } }
  const asked = [
    got(ask<Row<'datetimeHour' | 'eventType', 'requests'>>(env, 'workersInvocationsAdaptive', since, 'sum { requests } dimensions { datetimeHour eventType }')),
    got(ask<Row<'datetimeHour' | 'type', 'requests'>>(env, 'durableObjectsInvocationsAdaptiveGroups', since, 'sum { requests } dimensions { datetimeHour type }')),
    got(ask<Row<'datetimeHour', Periodic>>(env, 'durableObjectsPeriodicGroups', since, 'sum { duration rowsRead rowsWritten inboundWebsocketMsgCount } dimensions { datetimeHour }')),
    got(ask<Largest<'datetimeHour' | 'namespaceId', 'storedBytes'>>(env, 'durableObjectsSqlStorageGroups', since, 'max { storedBytes } dimensions { datetimeHour namespaceId }')),
    got(ask<Row<'datetimeHour', 'rowsRead' | 'rowsWritten'>>(env, 'd1AnalyticsAdaptiveGroups', since, 'sum { rowsRead rowsWritten } dimensions { datetimeHour }')),
    got(ask<Largest<'datetimeHour' | 'databaseId', 'databaseSizeBytes'>>(env, 'd1StorageAdaptiveGroups', since, 'max { databaseSizeBytes } dimensions { datetimeHour databaseId }')),
    got(ask<World>(env, 'durableObjectsPeriodicGroups', since, 'sum { cpuTime exceededMemoryErrors exceededCpuErrors fatalInternalErrors } quantiles { memoryUsageBytesP50 } max { memoryUsageBytes } dimensions { datetimeFifteenMinutes actorMemoryMb }', `, name: "${object}"`)),
  ] as const
  const [requests, invocations, periodic, objects, d1, databases, world] = await Promise.all(asked)
  // Messages that wake an object, and those to one that stays awake, are told apart: twenty of either are a request.
  const isMessage = (type: string) => /websocket/i.test(type)
  const [woke, came] = [usageOf(invocations, now, (r) => r.sum.requests / (isMessage(r.dimensions.type) ? MESSAGES_A_REQUEST : 1)), usageOf(periodic, now, (r) => r.sum.inboundWebsocketMsgCount / MESSAGES_A_REQUEST)]
  return {
    at: now,
    trouble: troubles.length < asked.length ? null : troubles.some((e) => e instanceof Refused) ? 'refused' : 'failed',
    usage: {
      // (What runs in an object is no request to a Worker.)
      requests: usageOf(requests, now, (r) => (['websocket', 'rpc', 'alarm'].includes(r.dimensions.eventType) ? 0 : r.sum.requests)),
      objectRequests: woke && came && { used: woke.used + came.used, lately: woke.lately + came.lately },
      objectDuration: usageOf(periodic, now, (r) => r.sum.duration),
      objectRowsRead: usageOf(periodic, now, (r) => r.sum.rowsRead),
      objectRowsWritten: usageOf(periodic, now, (r) => r.sum.rowsWritten),
      objectStorage: stored(objects, (r) => r.dimensions.namespaceId, (r) => r.max.storedBytes),
      d1RowsRead: usageOf(d1, now, (r) => r.sum.rowsRead),
      d1RowsWritten: usageOf(d1, now, (r) => r.sum.rowsWritten),
      d1Storage: stored(databases, (r) => r.dimensions.databaseId, (r) => r.max.databaseSizeBytes),
    },
    world: world?.length ? worldOf(world) : null,
  }

  function worldOf(rows: readonly World[]): CloudWorld {
    const sum = (of: keyof World['sum']) => rows.reduce((n, r) => n + r.sum[of], 0)
    // (0: not set, so what every Worker has.)
    const mb = Math.max(...rows.map((r) => +r.dimensions.actorMemoryMb))
    return {
      memory: rows.map((r) => ({ at: Date.parse(r.dimensions.datetimeFifteenMinutes), p50: r.quantiles.memoryUsageBytesP50, max: r.max.memoryUsageBytes })).sort((a, b) => a.at - b.at),
      memoryMost: mb ? mb * 1024 * 1024 : HEAP_MOST,
      cpuMs: sum('cpuTime') / 1000,
      overMemory: sum('exceededMemoryErrors'),
      overCpu: sum('exceededCpuErrors'),
      failed: sum('fatalInternalErrors'),
    }
  }
}

let last: { until: number; answer: Promise<CloudflareUsage> } | null = null
/** The account's use as it was told at most some minutes ago; `object`: the name of the world's own. */
export async function cloudflareUsage(env: UsageEnv, object: string, now = Date.now()): Promise<CloudflareUsage | { trouble: 'token' }> {
  if (!env.CLOUDFLARE_ANALYTICS_TOKEN) return { trouble: 'token' }
  if (last && now < last.until) return last.answer
  const mine = (last = { until: now + ASK_AGAIN_MS, answer: read(env, object, now) })
  const answer = await mine.answer
  if (answer.trouble) mine.until = now + AGAIN_MS
  return answer
}
