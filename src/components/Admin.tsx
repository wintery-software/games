import { useCallback, useEffect, useState } from 'react'

import { askToSignIn, useAccount } from '@/components/account'
import { go } from '@/components/nav'
import Reports from '@/components/Reports'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemTitle } from '@/components/ui/item'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { DEV_PANEL_ENABLED } from '@/shared/devTools'

// The admin screen (/admin/; worker/admin.ts), for the site's admins: the players' reports of problems (Reports.tsx),
// the admins (each named by an admin, found by their account's name or id), and on a dev server its tools. While
// there is no admin at all, the account named in FIRST_ADMIN may claim it; any other account is shown its id.

type Admin = { id: string; name: string; added: number }
type Found = { id: string; name: string; created: number; isAdmin: boolean }
type Me = { isAdmin: boolean; canClaim: boolean; admins: Admin[] }
type Part = 'reports' | 'admins' | 'tools'

const day = (ms: number) => new Date(ms).toLocaleDateString('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit' })

const json = (method: string, body?: unknown) => ({ method, headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) })

/** The admins, and a search for accounts to make admins. */
function Admins({ me, admins, onChange }: { me: string; admins: Admin[]; onChange: () => Promise<void> }) {
  const [q, setQ] = useState('')
  const [found, setFound] = useState<Found[] | null>(null)
  const [busy, setBusy] = useState(false)
  const find = async () => {
    if (!q.trim()) return setFound(null)
    const res = await fetch(`/api/admin/users?q=${encodeURIComponent(q.trim())}`, { cache: 'no-store' })
    setFound(res.ok ? ((await res.json()) as { users: Found[] }).users : [])
  }
  const change = async (run: () => Promise<Response>) => {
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
        {admins.map((a) => (
          <Item key={a.id} variant="outline" size="sm">
            <ItemContent>
              <ItemTitle>{a.name}{a.id === me ? '（你）' : ''}</ItemTitle>
              <ItemDescription className="font-mono">{a.id}</ItemDescription>
            </ItemContent>
            <ItemActions>
              <Button variant="outline" size="sm" disabled={busy || admins.length <= 1} onClick={() => void change(() => fetch(`/api/admin/admins/${a.id}`, json('DELETE')))}>
                移除
              </Button>
            </ItemActions>
          </Item>
        ))}
      </ItemGroup>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          void find()
        }}
      >
        <Input placeholder="昵称或账号 ID" value={q} onChange={(e) => setQ(e.target.value)} />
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
                <ItemTitle>{u.name}</ItemTitle>
                <ItemDescription>
                  <span className="font-mono">{u.id}</span> · {day(u.created)} 注册
                </ItemDescription>
              </ItemContent>
              <ItemActions>
                <Button size="sm" disabled={busy || u.isAdmin} onClick={() => void change(() => fetch('/api/admin/admins', json('POST', { id: u.id })))}>
                  {u.isAdmin ? '已是管理员' : '设为管理员'}
                </Button>
              </ItemActions>
            </Item>
          ))}
        </ItemGroup>
      )}
    </div>
  )
}

/** On a dev server, the screens made for working on the site. */
function Tools() {
  return (
    <div className="flex flex-wrap gap-2">
      <Button variant="outline" onClick={() => go('/cards/gandengyan/manager/')}>
        卡牌管理器
      </Button>
    </div>
  )
}

export default function AdminScreen() {
  const { user } = useAccount()
  const [me, setMe] = useState<Me | 'failed' | null>(null)
  const [part, setPart] = useState<Part>('reports')
  const [busy, setBusy] = useState(false)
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

  const claim = async () => {
    setBusy(true)
    await fetch('/api/admin/claim', json('POST')).catch(() => null)
    await load()
    setBusy(false)
  }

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
        {user && it && !it.isAdmin && (
          <div className="flex flex-col items-start gap-3">
            {it.canClaim ? (
              <>
                <p className="text-muted-foreground">尚无管理员</p>
                <Button disabled={busy} onClick={() => void claim()}>
                  成为管理员
                </Button>
              </>
            ) : (
              <p className="text-muted-foreground">
                此账号不是管理员（账号 ID：<span className="font-mono">{user.id}</span>）
              </p>
            )}
          </div>
        )}
        {user && it?.isAdmin && (
          <>
            <Tabs value={part} onValueChange={(v) => setPart(v as Part)}>
              <TabsList>
                <TabsTrigger value="reports">问题反馈</TabsTrigger>
                <TabsTrigger value="admins">管理员</TabsTrigger>
                {DEV_PANEL_ENABLED && <TabsTrigger value="tools">工具</TabsTrigger>}
              </TabsList>
            </Tabs>
            {part === 'reports' && <Reports />}
            {part === 'admins' && <Admins me={user.id} admins={it.admins} onChange={load} />}
            {part === 'tools' && <Tools />}
          </>
        )}
      </div>
    </div>
  )
}
