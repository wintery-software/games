// Gives a player things in Weat, as `system` (worker/weatGifts.ts), while the server runs and whether they play or not:
//
//   REASON=… node --env-file=.env.local scripts/weat-gift.mjs <username> <thing…>
//   REASON=… node --env-file=.env.local scripts/weat-gift.mjs <username> full      everything of theirs at its most (src/weat/whole.ts)
//
// A thing is a kind (src/weat/gear.ts), and after it, as wanted, @quality (0 to 4) and *how many: ak47@3 rifleRounds*90.
// All of them are given, or none. SYSTEM_KEY is the server's; SITE where it is; RUN names this giving: after a failure
// with no answer, ask again by the name it was told, and it is not given twice. AREA: another area, to try things in.
// REASON: why they are given, for the audit log (worker/audit.ts).

const { SYSTEM_KEY, SITE = 'http://localhost:9999', RUN = crypto.randomUUID(), AREA, REASON } = process.env
const [to, ...asked] = process.argv.slice(2)
if (!SYSTEM_KEY || !REASON || !to || !asked.length) {
  console.error('SYSTEM_KEY=… REASON=… node scripts/weat-gift.mjs <username> <kind[@quality][*n]… | full>')
  process.exit(64)
}
const isFull = asked.join() === 'full'
const things = asked.map((a) => {
  const [, kind, q = '0', n = '1'] = a.match(/^(\w+)(?:@(\d))?(?:\*(\d+))?$/) ?? []
  return { kind, q: +q, n: +n }
})
console.log('RUN', RUN)
const res = await fetch(`${SITE}/api/weat/gifts`, {
  method: 'POST',
  headers: { Authorization: `Bearer ${SYSTEM_KEY}`, 'Content-Type': 'application/json', 'X-Reason': encodeURIComponent(REASON) },
  body: JSON.stringify({ run: RUN, to, ...(isFull ? { isFull } : { things }), area: AREA }),
})
console.log(res.status, await res.text())
process.exitCode = res.ok ? 0 : 1
