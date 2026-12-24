// How far everyone has brought the alliance's goals (src/weat/alliance.ts), in the database: what each player has added to
// each in a day, one row each, and what the model is called, if an admin has given it another name than its own. The world adds to it (weat.ts), its admins see it and
// change the name (components/WeatAdminAlliance.tsx); what each stage takes is of the economy (weatEconomy.ts).
//
//   GET /api/weat/alliance   { model, points, days, players, canEdit }: how far each goal is, what was added each day, and
//                            by whom, the most first; to anyone but an admin none of it
//   PUT /api/weat/alliance   { model, was }: another name for the model: 409 if it is no longer called what it was seen to be

import { type AllianceDay, type AllianceNow, type AlliancePlayer, type Contribution, GOAL_IDS, type GoalPoints, MODEL_DEFAULT, MODEL_MOST, NO_POINTS, STEPS } from '../src/weat/alliance'
import { FIRST_AREA } from '../src/weat/grid'
import { dateAt } from '../src/weat/sun'
import zhCN from '../src/i18n/zh-CN/weat/world'
import { isAdmin } from './admin'
import { logged, logIf } from './adminLog'
import type { User } from './auth'
import { SYSTEM_ID } from './system'
import { type EconomyEnv, tellEconomy } from './weatEconomy'

/** So many of the days and of the players are told, the last and the first. */
const DAYS_MOST = 30
const PLAYERS_MOST = 50

/** Of each goal its points, as so many columns. */
const EACH = GOAL_IDS.map((goal) => `SUM(iif(goal = '${goal}', points, 0)) AS ${goal}`).join(', ')

/**
 * Writes down what players have added, and tells how far each goal then is. What is told of one is all they have added to
 * a goal that day, so to write it twice changes nothing.
 */
export async function contribute(db: D1Database, area: string, given: readonly Contribution[]): Promise<GoalPoints> {
  const rows = await db.batch<GoalPoints>([
    db
      .prepare(
        `INSERT INTO weat_contributions (area, goal, day, user_id, points)
         SELECT ?, value ->> 'goal', value ->> 'day', value ->> 'id', value ->> 'points' FROM json_each(?) WHERE true
         ON CONFLICT (area, goal, day, user_id) DO UPDATE SET points = MAX(points, excluded.points)`,
      )
      .bind(area, JSON.stringify(given)),
    db.prepare(`SELECT ${EACH} FROM weat_contributions WHERE area = ?`).bind(area),
  ])
  const now = rows[1].results[0]
  return Object.fromEntries(GOAL_IDS.map((goal) => [goal, now?.[goal] ?? NO_POINTS[goal]])) as GoalPoints
}

export const modelKept = async (db: D1Database): Promise<string> => (await db.prepare('SELECT model FROM weat_alliance WHERE id = 1').first<{ model: string }>())?.model ?? MODEL_DEFAULT

const { goal: GOAL, step: STEP } = zhCN.alliance
/** A stage is done: in the log, as of the site itself. */
export const logStage = (db: D1Database, area: string, { goal, stage }: { goal: (typeof GOAL_IDS)[number]; stage: number }) =>
  logged(db, { by: SYSTEM_ID, task: 'allianceStage', detail: `${area === FIRST_AREA ? '' : `${area}：`}${GOAL[goal]}第 ${stage} 阶段已完成${goal === 'training' ? `（${STEP[STEPS[stage - 1]]}）` : ''}`, at: Date.now() }, async () => {})

const isModel = (v: unknown): v is string => typeof v === 'string' && !!v && v === v.trim() && v.length <= MODEL_MOST

/** The answer to `request`, or null if it is not about this. */
export async function handleWeatAlliance(request: Request, env: EconomyEnv, user: User): Promise<Response | null> {
  if (new URL(request.url).pathname !== '/api/weat/alliance') return null
  const canEdit = await isAdmin(env, user)
  if (request.method === 'GET') {
    if (!canEdit) return Response.json({ model: '', points: NO_POINTS, days: [], players: [], count: 0, canEdit } satisfies AllianceNow)
    const [model, points, [days, players, count]] = await Promise.all([
      modelKept(env.DB),
      contribute(env.DB, FIRST_AREA, []),
      env.DB.batch([
        env.DB.prepare(`SELECT day, ${EACH} FROM weat_contributions WHERE area = ? GROUP BY day ORDER BY day DESC LIMIT ?`).bind(FIRST_AREA, DAYS_MOST),
        env.DB.prepare(
          `SELECT c.user_id AS id, u.name, u.username, ${EACH}, SUM(iif(c.day = ?, points, 0)) AS today
           FROM weat_contributions c LEFT JOIN users u ON u.id = c.user_id WHERE area = ? GROUP BY c.user_id ORDER BY SUM(points) DESC, c.user_id LIMIT ?`,
        ).bind(dateAt(Date.now()), FIRST_AREA, PLAYERS_MOST),
        env.DB.prepare('SELECT COUNT(DISTINCT user_id) AS n FROM weat_contributions WHERE area = ?').bind(FIRST_AREA),
      ]),
    ])
    return Response.json({ model, points, days: (days.results as AllianceDay[]).reverse(), players: players.results as AlliancePlayer[], count: (count.results as { n: number }[])[0].n, canEdit } satisfies AllianceNow)
  }
  if (request.method !== 'PUT') return new Response('Not found', { status: 404 })
  if (!canEdit) return Response.json({ error: 'admin' }, { status: 403 })
  const { model, was } = ((await request.json().catch(() => null)) ?? {}) as Record<string, unknown>
  if (!isModel(model) || typeof was !== 'string') return Response.json({ error: 'model' }, { status: 400 })
  const isStill = 'SELECT 1 WHERE coalesce((SELECT model FROM weat_alliance), ?) = ?'
  const done = await env.DB.batch([
    logIf(env.DB, { by: user.id, task: 'alliance', detail: `模型名称：${was} → ${model}`, at: Date.now() }, isStill, MODEL_DEFAULT, was),
    model === MODEL_DEFAULT
      ? env.DB.prepare('DELETE FROM weat_alliance WHERE model = ? RETURNING id').bind(was)
      : env.DB.prepare(`INSERT INTO weat_alliance (id, model) SELECT 1, ? WHERE EXISTS (${isStill}) ON CONFLICT (id) DO UPDATE SET model = excluded.model RETURNING id`).bind(model, MODEL_DEFAULT, was),
  ])
  if (!done[1].results.length) return Response.json({ error: 'changed' }, { status: 409 })
  await tellEconomy(env)
  return Response.json({ ok: true })
}
