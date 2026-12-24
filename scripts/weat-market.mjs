// Has the prices of Weat's food follow the real ones, as `system` (worker/weatMarket.ts): on a local server, which runs no
// cron. To be run once a month, after the 15th, when the index of the month before is out; more often changes nothing.
//
//   node --env-file=.env.local scripts/weat-market.mjs
//
// SYSTEM_KEY is the server's; SITE where it is.

const { SYSTEM_KEY, SITE = 'http://localhost:9999' } = process.env
if (!SYSTEM_KEY) {
  console.error('SYSTEM_KEY=… node scripts/weat-market.mjs')
  process.exit(64)
}
const res = await fetch(`${SITE}/api/weat/market`, {
  method: 'POST',
  headers: { Authorization: `Bearer ${SYSTEM_KEY}`, 'Content-Type': 'application/json' },
  body: JSON.stringify({ act: 'read' }),
})
console.log(new Date().toISOString(), res.status, await res.text())
process.exitCode = res.ok ? 0 : 1
