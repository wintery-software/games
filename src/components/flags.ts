// Where each flag's picture is, by its country's two letters: flag-icons' (MIT). Fetched only once one is shown (Flag.tsx).

const FLAGS = import.meta.glob<string>('/node_modules/flag-icons/flags/4x3/??.svg', { query: '?url&no-inline', import: 'default', eager: true })
export const flagOf = (country: string): string | undefined => FLAGS[`/node_modules/flag-icons/flags/4x3/${country.toLowerCase()}.svg`]
