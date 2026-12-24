import { createContext, type ReactNode, useContext, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { ChevronRight, type LucideIcon } from 'lucide-react'

import { leaveFor } from '@/components/address'
import { isLandscapePhone } from '@/components/layout'
import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
  useSidebar,
} from '@/components/ui/sidebar'
import { TooltipProvider } from '@/components/ui/tooltip'

// The screen of an admin's pages: what there is at the left, under its groups, and the page chosen beside it, under a
// head with its name and what is done on it (`PageActions`). The page is in the address (`#shops`), and what is
// open on it after that (`#shops/reeds`): the browser's back goes back there. A page once opened is kept as another is looked
// at, and what is typed there and not kept yet with it.

/** `badge`: what waits there. `nameOf`: what is open on it is called. `isWide`: it takes all the width there is. */
export type AdminPage = {
  id: string
  name: string
  icon: LucideIcon
  badge?: ReactNode
  isWide?: boolean
  nameOf?: (at: string) => ReactNode
  View: (props: { at: string | null; isOpen: boolean }) => ReactNode
}
export type AdminGroup = { name: string; pages: readonly AdminPage[] }
/** What leads away from it, at the foot. */
export type AdminWay = { name: string; icon: LucideIcon; onGo: () => void }

const Head = createContext<HTMLElement | null>(null)
const IsOpen = createContext(true)
/** Whether the page one is on is the one shown. */
export const useIsPageOpen = () => useContext(IsOpen)
/** What is done on a page, in its head, while it is the one shown. */
export function PageActions({ children }: { children: ReactNode }) {
  const head = useContext(Head)
  return useContext(IsOpen) && head ? createPortal(children, head) : null
}
/** The page that is shown, and what is open on it, as the address has it. */
const openNow = (): [page: string, at: string | null] => {
  const [page, at] = location.hash.slice(1).split('/')
  return [page, at ?? null]
}
const GONE = 'admin-page'
/** To another page, or to something on one, its lists at their first page. */
export function openPage(to: string) {
  if (location.hash === `#${to}`) return
  leaveFor(to)
  dispatchEvent(new Event(GONE))
}

export function AdminShell({ name, groups, ways, first, aliases = {} }: { name: string; groups: readonly AdminGroup[]; ways: readonly AdminWay[]; first: string; /** What pages were called in the address before. */ aliases?: Record<string, string> }) {
  const [[asked, at], setOpen] = useState<[string, string | null]>([first, null])
  const [head, setHead] = useState<HTMLElement | null>(null)
  const [isNarrow] = useState(isLandscapePhone)
  const pages = groups.flatMap((g) => g.pages)
  const page = pages.find((p) => p.id === (aliases[asked] ?? asked)) ?? pages.find((p) => p.id === first)!
  /** The pages opened, and what is, or was last, open on each. */
  const [opened, setOpened] = useState<Readonly<Record<string, string | null>>>({})
  useEffect(() => {
    const look = () => setOpen(openNow())
    look()
    for (const e of [GONE, 'popstate']) addEventListener(e, look)
    return () => {
      for (const e of [GONE, 'popstate']) removeEventListener(e, look)
    }
  }, [])
  useEffect(() => setOpened((o) => ({ ...o, [page.id]: at })), [page.id, at])
  return (
    <TooltipProvider>
      <SidebarProvider
        defaultOpen={!isNarrow}
        className="shadcn dark absolute inset-0 min-h-0 bg-background text-foreground"
        style={{ '--sidebar-width': 'calc(14rem + env(safe-area-inset-left))', '--sidebar-width-icon': 'calc(3rem + env(safe-area-inset-left))' } as object}
      >
        <Sidebar collapsible="icon" className="shadcn">
          <SidebarHeader className="pt-[max(8px,env(safe-area-inset-top))] pl-[calc(8px+env(safe-area-inset-left))]">
            <div className="flex h-8 items-center overflow-hidden px-2 text-sm font-semibold whitespace-nowrap group-data-[collapsible=icon]:hidden">{name}</div>
          </SidebarHeader>
          <SidebarContent className="overscroll-contain pl-[env(safe-area-inset-left)]">
            {groups.map((g) => (
              <SidebarGroup key={g.name}>
                <SidebarGroupLabel>{g.name}</SidebarGroupLabel>
                <SidebarGroupContent>
                  <SidebarMenu>
                    {g.pages.map((p) => (
                      <SidebarMenuItem key={p.id}>
                        <NavButton name={p.name} icon={p.icon} isActive={p === page} onGo={() => openPage(p.id)} />
                        {p.badge && <SidebarMenuBadge>{p.badge}</SidebarMenuBadge>}
                      </SidebarMenuItem>
                    ))}
                  </SidebarMenu>
                </SidebarGroupContent>
              </SidebarGroup>
            ))}
          </SidebarContent>
          <SidebarFooter className="pb-[max(8px,env(safe-area-inset-bottom))] pl-[calc(8px+env(safe-area-inset-left))]">
            <SidebarMenu>
              {ways.map((w) => (
                <SidebarMenuItem key={w.name}>
                  <NavButton {...w} />
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarFooter>
        </Sidebar>
        <SidebarInset className="h-full min-w-0 overflow-hidden">
          <header className="flex shrink-0 items-center gap-2 border-b pt-[env(safe-area-inset-top)] pr-[max(12px,env(safe-area-inset-right))] pl-3">
            <div className="flex h-13 min-w-0 flex-1 items-center gap-2 landscape-phone:h-11">
              <SidebarTrigger aria-label="导航" />
              <Separator orientation="vertical" className="mr-1 !h-4 !self-center" />
              {at && page.nameOf ? (
                <>
                  <Button variant="ghost" size="sm" className="px-2 text-muted-foreground" onClick={() => openPage(page.id)}>
                    {page.name}
                  </Button>
                  <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                  <h1 className="truncate text-sm font-medium">{page.nameOf(at)}</h1>
                </>
              ) : (
                <h1 className="truncate text-sm font-medium">{page.name}</h1>
              )}
            </div>
            <div ref={setHead} className="flex shrink-0 items-center gap-2" />
          </header>
          <Head.Provider value={head}>
            <div className="relative min-h-0 flex-1">
              {pages
                .filter((p) => p === page || p.id in opened)
                .map((p) => (
                  <div key={p.id} hidden={p !== page} className="absolute inset-0 overflow-y-auto overscroll-contain">
                    <div className={`mx-auto flex w-full flex-col gap-4 px-4 pt-4 pr-[max(16px,env(safe-area-inset-right))] pb-[max(24px,env(safe-area-inset-bottom))] lg:gap-6 lg:px-6 lg:pt-6 ${p.isWide ? 'max-w-[1500px]' : 'max-w-4xl'}`}>
                      <IsOpen.Provider value={p === page}>
                        <p.View at={p === page ? at : opened[p.id]} isOpen={p === page} />
                      </IsOpen.Provider>
                    </div>
                  </div>
                ))}
            </div>
          </Head.Provider>
        </SidebarInset>
      </SidebarProvider>
    </TooltipProvider>
  )
}

function NavButton({ name, icon: Icon, isActive, onGo }: AdminWay & { isActive?: boolean }) {
  const { setOpenMobile } = useSidebar()
  return (
    <SidebarMenuButton tooltip={name} isActive={isActive} aria-current={isActive ? 'page' : undefined} onClick={() => (setOpenMobile(false), onGo())}>
      <Icon />
      <span>{name}</span>
    </SidebarMenuButton>
  )
}
