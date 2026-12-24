// A long list a page at a time (components/Pages.tsx): the server is asked for a page of it (`page`, from 1 on), and says how many there are in all.

export type Paged<T> = { rows: T[]; total: number }

export const pagesOf = (total: number, size: number) => Math.max(1, Math.ceil(total / size))
/** How many come before a page. */
export const beforePage = (page: number, size: number) => (page - 1) * size
/** The page that is written so; the first, if none is. */
export function pageFrom(text: string | null) {
  const page = Number(text)
  return Number.isInteger(page) && page > 0 && page < 1e6 ? page : 1
}
export const pageAsked = (url: URL) => pageFrom(url.searchParams.get('page'))
export const pageOf = <T>(all: readonly T[], page: number, size: number): T[] => all.slice(beforePage(page, size), page * size)
