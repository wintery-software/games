import { useCallback, useEffect, useState } from 'react'

import { askToSignIn, useAccount } from '@/components/account'
import { AuditLog } from '@/components/AuditLog'
import { ReasonAsked, sendAdmin } from '@/components/AuditReason'
import { go } from '@/components/nav'
import Reports, { when } from '@/components/Reports'
import { ALL_TIME, TimeRangePicker } from '@/components/TimeRangePicker'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemTitle } from '@/components/ui/item'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { DEV_PANEL_ENABLED } from '@/shared/devTools'

// The admin screen (/admin/; worker/admin.ts), for the site's admins: the players' reports of problems (Reports.tsx),
// the admins, what they and the site itself have done (AuditLog.tsx), and on a dev server its tools. The super admin (SUPER_ADMIN_ID) names and removes the admins, found by
// their account's name or id; an admin sees who they are. Any other account is shown its id.

type Admin = { id: string; name: string; addedAt: number }
type Found = { id: string; username: string; name: string; createdAt: number; isAdmin: boolean; isSuper: boolean }
/** `isDev`: on a local server, where the ranks are the dev sign-in's usernames (worker/admin.ts), not named here. */
type Me = { isAdmin: boolean; isSuper: boolean; isDev?: boolean; superAdmin: { id: string; name: string } | null; admins: Admin[] }
type Part = 'reports' | 'admins' | 'log' | 'tools'

/** The super admin and the admins; to the super admin, the way to remove them and a search for accounts to make admins. */
function Admins({ me, it, onChange }: { me: string; it: Me; onChange: () => Promise<void> }) {
  const [q, setQ] = useState('')
  const [found, setFound] = useState<Found[] | null>(null)
  const [busy, setBusy] = useState(false)
  const find = async () => {
    if (!q.trim()) return setFound(null)
    const res = await fetch(`/api/admin/users?q=${encodeURIComponent(q.trim())}`, { cache: 'no-store' })
    setFound(res.ok ? ((await res.json()) as { users: Found[] }).users : [])
  }
  const change = async (run: () => Promise<unknown>) => {
    setBusy(true)
    try {
      await run()
      await onChange()
      if (found) await find()
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="flex flex-col gap-6">
      <ItemGroup className="gap-2">
        {it.superAdmin && (
          <Item variant="outline" size="sm">
            <ItemContent>
              <ItemTitle>
                {it.superAdmin.name}
                {it.superAdmin.id === me ? '（你）' : ''}
                <Badge variant="secondary">超级管理员</Badge>
              </ItemTitle>
              <ItemDescription className="font-mono">{it.superAdmin.id}</ItemDescription>
            </ItemContent>
          </Item>
        )}
        {it.admins.map((a) => (
          <Item key={a.id} variant="outline" size="sm">
            <ItemContent>
              <ItemTitle>
                {a.name}
                {a.id === me ? '（你）' : ''}
              </ItemTitle>
              <ItemDescription className="font-mono">{a.id}</ItemDescription>
            </ItemContent>
            {it.isSuper && !it.isDev && (
              <ItemActions>
                <Button variant="outline" size="sm" disabled={busy} onClick={() => void change(() => sendAdmin(`/api/admin/admins/${a.id}`, undefined, { method: 'DELETE' }))}>
                  移除
                </Button>
              </ItemActions>
            )}
          </Item>
        ))}
      </ItemGroup>
      {it.isSuper && !it.isDev && (
        <>
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              void find()
            }}
          >
            <Input placeholder="昵称、用户名或账号 ID" value={q} onChange={(e) => setQ(e.target.value)} />
            <Button type="submit" variant="outline">
              查找
            </Button>
          </form>
          {found && found.length === 0 && <p className="text-muted-foreground">未找到账号</p>}
          {found && found.length > 0 && (
            <ItemGroup className="gap-2">
              {found.map((u) => (
                <Item key={u.id} variant="outline" size="sm">
                  <ItemContent>
                    <ItemTitle>
                      {u.name} <span className="font-mono text-muted-foreground">@{u.username}</span>
                    </ItemTitle>
                    <ItemDescription>
                      <span className="block font-mono">{u.id}</span>
                      <span className="block">注册于 <span className="font-mono">{when(u.createdAt)}</span></span>
                    </ItemDescription>
                  </ItemContent>
                  <ItemActions>
                    <Button size="sm" disabled={busy || u.isAdmin} onClick={() => void change(() => sendAdmin('/api/admin/admins', { id: u.id }))}>
                      {u.isSuper ? '超级管理员' : u.isAdmin ? '已是管理员' : '设为管理员'}
                    </Button>
                  </ItemActions>
                </Item>
              ))}
            </ItemGroup>
          )}
        </>
      )}
    </div>
  )
}

/** The screens made for working on the site; of the cards, on a dev server only. */
function Tools() {
  return (
    <div className="flex flex-wrap gap-2">
      {DEV_PANEL_ENABLED && (
        <Button variant="outline" onClick={() => go('/cards/gandengyan/manager/')}>
          卡牌管理器
        </Button>
      )}
      <Button variant="outline" onClick={() => go('/weat/admin/')}>
        Weat 管理员后台
      </Button>
    </div>
  )
}

export default function AdminScreen() {
  const { user } = useAccount()
  const [me, setMe] = useState<Me | 'failed' | null>(null)
  const [part, setPart] = useState<Part>('reports')
  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/admin', { cache: 'no-store' })
      setMe(res.ok ? ((await res.json()) as Me) : 'failed')
    } catch {
      setMe('failed')
    }
  }, [])
  useEffect(() => {
    if (user) void load()
  }, [user, load])

  const it = me && me !== 'failed' ? me : null
  return (
    <div className="shadcn dark absolute inset-x-0 top-(--bar) bottom-0 overflow-y-auto overscroll-contain bg-background text-foreground">
      <div className="mx-auto flex max-w-3xl flex-col gap-4 px-[max(3vw,16px)] pt-6 pb-[max(24px,env(safe-area-inset-bottom))] landscape-phone:pl-[max(3vw,16px,env(safe-area-inset-left))]">
        {user === null && (
          <div className="flex flex-col items-start gap-3">
            <p className="text-muted-foreground">请先登录</p>
            <Button onClick={() => askToSignIn('/admin/', () => {})}>登录</Button>
          </div>
        )}
        {me === 'failed' && (
          <div className="flex flex-col items-start gap-3">
            <p className="text-muted-foreground">加载失败</p>
            <Button variant="outline" onClick={() => void load()}>
              重试
            </Button>
          </div>
        )}
        {/* (Its id, for the super admin to name it, or to be SUPER_ADMIN_ID: worker/admin.ts.) */}
        {user && it && !it.isAdmin && (
          <p className="text-muted-foreground">
            此账号不是管理员（账号 ID：<span className="font-mono">{user.id}</span>）
          </p>
        )}
        {user && it?.isAdmin && (
          <>
            <Tabs value={part} onValueChange={(v) => setPart(v as Part)}>
              <TabsList>
                <TabsTrigger value="reports">问题反馈</TabsTrigger>
                <TabsTrigger value="admins">管理员</TabsTrigger>
                <TabsTrigger value="log">审计日志</TabsTrigger>
                <TabsTrigger value="tools">工具</TabsTrigger>
              </TabsList>
            </Tabs>
            {part === 'reports' && <Reports />}
            {part === 'admins' && <Admins me={user.id} it={it} onChange={load} />}
            {part === 'log' && (
              <AuditLog
                frame={(filters, log) => (
                  <>
                    <div className="flex flex-wrap gap-2">
                      {filters}
                      <TimeRangePicker offer={ALL_TIME} />
                    </div>
                    {log}
                  </>
                )}
              />
            )}
            <ReasonAsked />
            {part === 'tools' && <Tools />}
          </>
        )}
      </div>
    </div>
  )
}
