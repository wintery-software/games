import { type MouseEvent, type ReactNode, useCallback, useEffect, useRef, useState } from 'react'

import { addressWith, PAGE, putInAddress, useInAddress } from '@/components/address'
import { Button } from '@/components/ui/button'
import { Pagination, PaginationContent, PaginationEllipsis, PaginationItem, PaginationLink, PaginationNext, PaginationPrevious } from '@/components/ui/pagination'
import { type Paged, pageFrom, pageOf, pagesOf } from '@/shared/paging'

// A long list on an admin page, a page at a time (shared/paging.ts), its page in the address (`?log-page=3`, by the name
// the list has there). What the page has all of is cut here (`usePages`); what the server has is asked for by the page
// (`useAskedPages`). Under it `PageTurner`. Nothing is ever added to the foot of a list.

/** `by`: what the list goes by, its filters and its time: with another it begins at the first page. */
function usePageNumber(list: string, by: string) {
  const name = `${list}${PAGE}`
  const page = pageFrom(useInAddress(name))
  const was = useRef(by)
  const isOther = was.current !== by
  useEffect(() => {
    if (was.current === by) return
    was.current = by
    putInAddress(name, null)
  }, [by, name])
  return [isOther ? 1 : page, name] as const
}
export type Turning = { page: number; pages: number; total: number; /** What it is in the address. */ name: string }

/** The page of a list that is all here. */
export function usePages<T>(list: string, all: readonly T[], size: number, by = ''): Turning & { rows: T[] } {
  const [asked, name] = usePageNumber(list, by)
  const pages = pagesOf(all.length, size)
  const page = Math.min(asked, pages)
  return { rows: pageOf(all, page, size), page, pages, total: all.length, name }
}

/** The page of a list the server has, asked for when it is come to, and again every so often if it is to be. `path`: what is asked for, but for the page. */
export function useAskedPages<A extends Paged<unknown>>(list: string, path: string, size: number, isOpen: boolean, everyMs?: number) {
  const [asked, name] = usePageNumber(list, path)
  const url = `${path}${path.includes('?') ? '&' : '?'}page=${asked}`
  const [got, setGot] = useState<{ url: string; is: A | 'failed' } | null>(null)
  const last = useRef(0)
  const reload = useCallback(async () => {
    const no = ++last.current
    const res = await fetch(url, { cache: 'no-store' }).catch(() => null)
    const is = res?.ok ? ((await res.json()) as A) : null
    // (Something else has been asked for since. And what there was stays, should it fail once.)
    if (no === last.current) setGot((was) => (is ? { url, is } : was?.url === url ? was : { url, is: 'failed' }))
  }, [url])
  useEffect(() => {
    if (!isOpen) return
    void reload()
    if (!everyMs) return
    const timer = setInterval(() => document.hidden || void reload(), everyMs)
    return () => clearInterval(timer)
  }, [isOpen, reload, everyMs])
  const answer = got?.is ?? null
  const total = answer && answer !== 'failed' ? answer.total : 0
  const pages = pagesOf(total, size)
  // (There are fewer than there were.)
  const isPast = got?.url === url && total > 0 && asked > pages
  useEffect(() => {
    if (isPast) putInAddress(name, `${pages}`)
  }, [isPast, name, pages])
  return { answer, reload, page: Math.min(asked, answer ? pages : asked), pages, total, name }
}

/** Such a list: `children`, its rows; or that there are none, or that they did not come. */
export function AskedPages<T>({ of, none = '暂无记录', children }: { of: ReturnType<typeof useAskedPages<Paged<T>>>; none?: string; children: (rows: readonly T[]) => ReactNode }) {
  const { answer, reload } = of
  if (answer === 'failed')
    return (
      <div className="flex flex-col items-start gap-3 py-3">
        <p className="text-muted-foreground">加载失败</p>
        <Button variant="outline" onClick={() => void reload()}>
          重试
        </Button>
      </div>
    )
  if (!answer) return null
  return (
    <>
      {answer.total ? children(answer.rows) : <p className="py-6 text-center text-sm text-muted-foreground">{none}</p>}
      <PageTurner of={of} />
    </>
  )
}

/** The pages told by number: the first, the last, and those about the one that is shown; null: some left out. */
export function numbersOf(page: number, pages: number): (number | null)[] {
  const near = Math.min(Math.max(page, 3), pages - 2)
  const shown = [...new Set([1, near - 1, near, near + 1, pages])].filter((n) => n >= 1 && n <= pages).sort((a, b) => a - b)
  return shown.flatMap((n, i) => {
    const gap = n - (shown[i - 1] ?? 0)
    return gap === 2 ? [n - 1, n] : gap > 2 ? [null, n] : [n]
  })
}
/** The way to its other pages, if it has any. */
export function PageTurner({ of: { page, pages, total, name } }: { of: Turning }) {
  const own = useRef<HTMLDivElement>(null)
  if (pages < 2) return null
  const to = (n: number) => {
    const value = n > 1 ? `${n}` : null
    return {
      href: addressWith(name, value),
      onClick: (e: MouseEvent) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey) return
        e.preventDefault()
        putInAddress(name, value)
        const list = own.current?.parentElement
        if (list && list.getBoundingClientRect().top < 0) list.scrollIntoView()
      },
    }
  }
  // (As shadcn has it for a link that leads nowhere.)
  const end = (isEnd: boolean) => (isEnd ? { 'aria-disabled': true, tabIndex: -1, className: 'pointer-events-none opacity-50' } : {})
  return (
    <div ref={own} className="@container">
      <Pagination aria-label="分页" className="items-center justify-between gap-3 @max-xl:justify-center">
        <span className="text-sm text-muted-foreground tabular-nums @max-xl:hidden">共 {total.toLocaleString('zh-CN')} 项</span>
        <PaginationContent>
          <PaginationItem>
            <PaginationPrevious text="上一页" aria-label="上一页" {...to(Math.max(1, page - 1))} {...end(page === 1)} />
          </PaginationItem>
          <PaginationItem className="px-2 text-sm tabular-nums @xl:hidden">
            {page} / {pages}
          </PaginationItem>
          {numbersOf(page, pages).map((n, i) => (
            <PaginationItem key={n ?? `gap ${i}`} className="@max-xl:hidden">
              {n === null ? (
                <PaginationEllipsis />
              ) : (
                <PaginationLink isActive={n === page} aria-label={`第 ${n} 页`} className="tabular-nums" {...to(n)}>
                  {n}
                </PaginationLink>
              )}
            </PaginationItem>
          ))}
          <PaginationItem>
            <PaginationNext text="下一页" aria-label="下一页" {...to(Math.min(pages, page + 1))} {...end(page === pages)} />
          </PaginationItem>
        </PaginationContent>
      </Pagination>
    </div>
  )
}
