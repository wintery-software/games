// Which version of Weat runs (src/weat/VERSIONING.md), for what is noted down with it: as the build wrote it with the
// site's files (scripts/version.mjs).

export type WeatVersion = { /** `0.7.12` */ number: string; /** The whole hash. */ commit: string }

let known: WeatVersion | null = null

/** The version, or null where the build could not tell it. Asked for once, then kept. */
export async function weatVersion(env: { ASSETS: Fetcher }): Promise<WeatVersion | null> {
  if (known) return known
  const answer = await env.ASSETS.fetch('https://assets/version.json').catch(() => null)
  if (answer?.ok) known = ((await answer.json()) as { weat?: WeatVersion | null }).weat ?? null
  return known
}
