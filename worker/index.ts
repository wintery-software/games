// games.wintery.io: the static site, the accounts (worker/auth.ts), and each game's online rooms, one Durable
// Object per room: eight-ball's (worker/billiards.ts), and the card tables: blackjack's, dou dizhu's and gan deng
// yan's (worker/blackjack.ts, worker/doudizhu.ts, worker/gandengyan.ts). For each game, at /api/<game> (eight-ball,
// blackjack, doudizhu, gandengyan or gandengyan-classic, the classic game's tables, without skill cards):
//
//   POST /api/<game>             makes a room and answers { code } (eight-ball's takes { clock, assist })
//   GET  /api/<game>/:code/ws    joins it over a WebSocket
//   GET  /api/<game>/:code       answers { back }: whether this player should go back in
//
// The shared world (worker/weat.ts) has areas instead of rooms, at /api/weat/<area>/ws; the lines told in it while one
// waits are at /api/weat/tips (worker/weatTips.ts), their translations at
// /api/weat/translation (worker/weatTranslator.ts), the guns' numbers at /api/weat/guns (worker/weatGuns.ts), those the functions go by at /api/weat/functions (worker/weatFunctions.ts), what of
// its map is so at /api/weat/checks (worker/weatChecks.ts), what
// all costs there at /api/weat/economy (worker/weatEconomy.ts), how that follows real prices at /api/weat/market
// (worker/weatMarket.ts), its shops at /api/weat/shops (worker/weatShops.ts), its players at /api/weat/users (worker/weatUsers.ts),
// what is to be made anew by hand at /api/weat/assets (worker/weatAssets.ts), the goals they share at /api/weat/alliance (worker/weatAlliance.ts), the luck there is in its world at /api/weat/luck (worker/weatLuck.ts),
// how the server does as it runs it at /api/weat/performance (worker/weatPerformance.ts), and what went wrong and is repaired
// at night at /api/weat/repairs (worker/weatRepairs.ts).
//
// The player is the one signed in (the cookie).
//
// And the reports of a problem met in a game (worker/reports.ts), the errors no one caught (worker/errors.ts), and the admin screen's own requests
// (worker/admin.ts).

import { PROTOCOL } from '../src/config/protocol'
import { isCode, newCode } from '../src/shared/codes'
import { placeOf } from '../src/shared/errors'
import { FIRST_AREA } from '../src/weat/grid'
import { handleAdmin } from './admin'
import { handleAuth, userOf } from './auth'
import { EightBallRoom } from './billiards'
import { BlackjackTable } from './blackjack'
import { DoudizhuTable } from './doudizhu'
import { GandengyanTable } from './gandengyan'
import { changeChips, chipsChange, devChips, gandengyanClassicTable } from './seats'
import { handleErrors, keepProblem } from './errors'
import { handleReports } from './reports'
import { handleShop } from './shop'
import { handleWorkshop } from './workshop'
import { WeatArea } from './weat'
import { handleWeatAlliance } from './weatAlliance'
import { handleWeatAssets } from './weatAssets'
import { handleWeatChecks } from './weatChecks'
import { handleWeatPerformance, type PerformanceEnv } from './weatPerformance'
import { handleWeatEconomy } from './weatEconomy'
import { handleWeatCars } from './weatCars'
import { handleWeatFunctions } from './weatFunctions'
import { handleWeatGuns } from './weatGuns'
import { handleWeatLuck, type LuckArea } from './weatLuck'
import { followMarket, handleWeatMarket } from './weatMarket'
import { handleWeatRepairs, isRepairer, REPAIRER, type RepairsEnv } from './weatRepairs'
import { handleWeatShops } from './weatShops'
import { handleWeatTips } from './weatTips'
import { handleWeatUsers } from './weatUsers'
import { handleWeatTranslation, type TranslatorEnv, WeatTranslator } from './weatTranslator'
import { handleWeatGifts } from './weatGifts'
import { isSystem, SYSTEM_ID, type SystemEnv } from './system'

export { EightBallRoom, BlackjackTable, DoudizhuTable, GandengyanTable, WeatArea, WeatTranslator }

interface Env extends TranslatorEnv, SystemEnv, PerformanceEnv, RepairsEnv {
  ASSETS: Fetcher
  EIGHT_BALL_ROOMS: DurableObjectNamespace<EightBallRoom>
  BLACKJACK_TABLES: DurableObjectNamespace<BlackjackTable>
  DOUDIZHU_TABLES: DurableObjectNamespace<DoudizhuTable>
  GANDENGYAN_TABLES: DurableObjectNamespace<GandengyanTable>
  WEAT_AREAS: DurableObjectNamespace<WeatArea>
  /** On a local server only (.env): where the dev panel's settings files are written (scripts/settings-server.mjs). */
  DEV_SETTINGS_SERVER?: string
}

/** The games with online rooms, by their name in /api/<game>. */
type Game = 'eight-ball' | 'blackjack' | 'doudizhu' | 'gandengyan' | 'gandengyan-classic'

/** The room with this code, of this game. */
function roomOf(env: Env, game: Game, code: string) {
  if (game === 'eight-ball') return env.EIGHT_BALL_ROOMS.getByName(code)
  if (game === 'blackjack') return env.BLACKJACK_TABLES.getByName(code)
  if (game === 'gandengyan-classic') return gandengyanClassicTable(env, code)
  return game === 'doudizhu' ? env.DOUDIZHU_TABLES.getByName(code) : env.GANDENGYAN_TABLES.getByName(code)
}

const site = {
  async fetch(request, env) {
    const url = new URL(request.url)
    const auth = await handleAuth(request, env)
    if (auth) return auth
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request)
    // The dev panel's settings files, written on this machine: a local server's only (the site has no such address).
    // And the card manager's cards, written into the deck (scripts/cards.mjs), the same way.
    if (url.pathname.startsWith('/api/settings/') || url.pathname.startsWith('/api/cards/')) {
      if (!env.DEV_SETTINGS_SERVER) return new Response('Not found', { status: 404 })
      return fetch(new Request(env.DEV_SETTINGS_SERVER + url.pathname, request))
    }
    // A page that no longer speaks the server's language is let into no room (it refreshes: src/shared/newVersion.ts). One of before this was asked speaks the first.
    if (url.pathname.endsWith('/ws') && Number(url.searchParams.get('protocol') ?? 1) !== PROTOCOL) return new Response('Refresh the page', { status: 426 })
    // What a script gives a player in Weat: by its key, signed in as no one (weatGifts.ts).
    const gifts = await handleWeatGifts(request, env)
    if (gifts) return gifts
    // What all costs in Weat, changed by a script that acts as `system` (weatEconomy.ts, weatMarket.ts); and what the maker of assets asks (weatAssets.ts).
    const automatic = (await isSystem(request, env)) && ((await handleWeatEconomy(request, env, SYSTEM_ID)) ?? (await handleWeatMarket(request, env, SYSTEM_ID)) ?? (await handleWeatAssets(request, env, SYSTEM_ID)))
    if (automatic) return automatic
    // What the script that repairs the site asks and tells, by a key of its own (weatRepairs.ts).
    const repairs = (await isRepairer(request, env)) && (await handleWeatRepairs(request, env, REPAIRER))
    if (repairs) return repairs
    // Everything here is for players signed in.
    const user = await userOf(request, env)
    if (!user) return new Response('Signed out', { status: 401 })
    /** The request on to a room or table, saying who it is from (set here only: the objects are reached through this Worker alone). */
    const as = () => {
      const r = new Request(request)
      r.headers.set('X-User-Id', user.id)
      r.headers.set('X-User-Name', encodeURIComponent(user.name))
      return r
    }
    // The errors a page met (errors.ts).
    const errors = await handleErrors(request, env)
    if (errors) return errors
    // The reports of a problem (reports.ts) and the admin screen (admin.ts).
    const reports = await handleReports(request, env, user)
    if (reports) return reports
    const admin = await handleAdmin(request, env, user)
    if (admin) return admin
    // What is bought with chips (shop.ts).
    const shop = await handleShop(request, env, user)
    if (shop) return shop
    // anycube's workshop: the levels players publish (workshop.ts).
    const workshop = await handleWorkshop(request, env, user)
    if (workshop) return workshop
    // The dev panel's chips: on a local server only (DEV_ORIGINS, as its sign-in by username; never set on the site).
    // (GET: where they are now in the game of `?game=`, at a table the seat's, and the fewest they may be left with; seats.ts, DevChips.)
    if (url.pathname === '/api/dev/chips' && (request.method === 'GET' || request.method === 'POST')) {
      if (!env.DEV_ORIGINS) return new Response('Not found', { status: 404 })
      const game = url.searchParams.get('game') ?? ''
      let now
      if (request.method === 'GET') now = await devChips(env, user.id, game)
      else {
        const change = chipsChange(await request.json().catch(() => null))
        if (!change) return new Response('Bad request', { status: 400 })
        now = await changeChips(env, user.id, change, game)
      }
      // (Null: at a table that has no seat for the account any more.)
      if (!now) return Response.json({ error: 'not seated' }, { status: 409 })
      return Response.json({ user: { ...user, chips: now.chips }, floor: now.floor })
    }
    // The dev panel's 领取 claims, all given back: on a local server only.
    if (url.pathname === '/api/dev/claims' && request.method === 'POST') {
      if (!env.DEV_ORIGINS) return new Response('Not found', { status: 404 })
      await env.DB.prepare('UPDATE users SET claims = 0 WHERE id = ?').bind(user.id).run()
      return Response.json({ user: { ...user, claims: 0 } })
    }
    // What is edited of Weat: the survival guide's lines (weatTips.ts) and their translations (weatTranslator.ts), the guns' numbers (weatGuns.ts), those the functions go by (weatFunctions.ts), and what of its map is so (weatChecks.ts).
    const edited = (await handleWeatTips(request, env, user)) ?? (await handleWeatTranslation(request, env, user)) ?? (await handleWeatGuns(request, env, user)) ?? (await handleWeatFunctions(request, env, user)) ?? (await handleWeatChecks(request, env, user)) ?? (await handleWeatCars(request, env, user))
    if (edited) return edited
    // What all costs there, as its admins and shops' owners change it (weatEconomy.ts), and as it follows real prices (weatMarket.ts).
    const economy = (await handleWeatEconomy(request, env, user)) ?? (await handleWeatMarket(request, env, user))
    if (economy) return economy
    // Its shops: what they are called, have and have traded (weatShops.ts).
    const shops = await handleWeatShops(request, env, user)
    if (shops) return shops
    // How far its players have brought the alliance's goals (weatAlliance.ts).
    const alliance = await handleWeatAlliance(request, env, user)
    if (alliance) return alliance
    // Its players, as the super admin manages them (weatUsers.ts).
    const users = await handleWeatUsers(request, env, user)
    if (users) return users
    // What of it is to be made anew by hand (weatAssets.ts).
    const assets = await handleWeatAssets(request, env, user)
    if (assets) return assets
    // The luck there is in its world (weatLuck.ts).
    const luck = await handleWeatLuck(request, env, user, (name) => env.WEAT_AREAS.getByName(name) as unknown as LuckArea)
    if (luck) return luck
    // What went wrong, and its repair at night (weatRepairs.ts).
    const repair = await handleWeatRepairs(request, env, user)
    if (repair) return repair
    // How its server does (weatPerformance.ts).
    const performance = await handleWeatPerformance(request, env, user)
    if (performance) return performance
    // The shared world's areas (weat.ts): one for now. (On a local server, others too, to try things in.)
    const area = url.pathname.match(/^\/api\/weat\/([a-z0-9-]{1,24})\/ws$/)
    if (area) {
      if (area[1] !== FIRST_AREA && !env.DEV_ORIGINS) return new Response('Not found', { status: 404 })
      if (request.headers.get('Upgrade') !== 'websocket') return new Response('Bad request', { status: 400 })
      return env.WEAT_AREAS.getByName(area[1]).fetch(as())
    }
    const room = url.pathname.match(/^\/api\/(eight-ball|blackjack|doudizhu|gandengyan-classic|gandengyan)(?:\/([^/]+)(\/ws)?)?$/)
    if (!room) return new Response('Not found', { status: 404 })
    const game = room[1] as Game
    if (!room[2]) {
      if (request.method !== 'POST') return new Response('Not found', { status: 404 })
      // (A classic table is one because of where it was asked for, whatever the request says.)
      const asked = game === 'gandengyan-classic' ? { isClassic: true } : await request.json().catch(() => ({}))
      for (let i = 0; i < 8; i++) {
        const code = newCode()
        if (await roomOf(env, game, code).create(code, asked)) return Response.json({ code })
      }
      return new Response('No room free', { status: 503 })
    }
    const code = room[2].toUpperCase()
    if (!isCode(code)) return new Response('Bad request', { status: 400 })
    if (room[3]) {
      if (request.headers.get('Upgrade') !== 'websocket') return new Response('Bad request', { status: 400 })
      return roomOf(env, game, code).fetch(as())
    }
    if (request.method !== 'GET') return new Response('Not found', { status: 404 })
    return Response.json({ back: await roomOf(env, game, code).back(user.id) })
  },
  /** Once a month (wrangler.toml). */
  async scheduled(_, env) {
    console.log('market:', await followMarket(env))
  },
} satisfies ExportedHandler<Env>

export default {
  ...site,
  async fetch(request, env) {
    try {
      return await site.fetch(request, env)
    } catch (e) {
      // (Nothing in it caught this: kept for its repair, errors.ts.)
      await keepProblem(env, 'server', placeOf(new URL(request.url).pathname), e)
      throw e
    }
  },
} satisfies ExportedHandler<Env>
