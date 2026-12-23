import { useContext, useEffect, useState, type ReactNode } from 'react'

import { askToSignIn, signOut, useAccount } from '@/components/account'
import { Front } from '@/components/Bar'
import { GlassButton, GlassSelect, Switch } from '@/components/kit'
import { useGlass } from '@/components/look'
import { go } from '@/components/nav'
import { Button } from '@/components/ui/button'
import { Field, FieldContent, FieldDescription, FieldGroup, FieldLabel, FieldLegend, FieldSeparator, FieldSet } from '@/components/ui/field'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch as PlainSwitch } from '@/components/ui/switch'
import Rename from '@/components/Rename'
import { useInstalled } from '@/components/installed'
import { useScene } from '@/components/Scenes'
import { useNav } from '@/components/useNav'
import { useSettings } from '@/components/useSettings'
import { refresh } from '@/shared/newVersion'
import type { Look } from '@/shared/settings'

// The settings screen, from the button at the end of every menu's bar (Bar.tsx): the look of the controls, the
// sound, and the account (and to an admin, the way to the admin screen, Admin.tsx). The games' own menus keep the sound and the account too (GameBase.tsx), for use
// without leaving the game. In the plain look it is a form laid out as shadcn/ui lays one out (its Field), not the
// glass's rows drawn plain.

const LOOK_NAME: Record<Look, string> = { glass: '玻璃', plain: '简洁' }

/** A group of rows, plain (the kit's rule: glass on the controls, plain panels). */
function Group({ children }: { children: ReactNode }) {
  return <div className="divide-y divide-white/10 rounded-[22px] border border-white/10 bg-[#040303]/40">{children}</div>
}

/** One row: its name at the leading edge, its control at the trailing one. A `label` row is pressed anywhere along it. */
function Row({ name, label, children }: { name: ReactNode; label?: boolean; children: ReactNode }) {
  const Box = label ? 'label' : 'div'
  return (
    <Box className="flex min-h-16 items-center justify-between gap-4 py-2 pr-2 pl-5">
      <span className="min-w-0 truncate text-[16px]">{name}</span>
      <span className="flex shrink-0 items-center gap-2">{children}</span>
    </Box>
  )
}

/** Whether the account signed in is an admin (worker/admin.ts): asked when it signs in. */
function useIsAdmin() {
  const id = useAccount().user?.id
  const [isAdmin, setAdmin] = useState(false)
  useEffect(() => {
    setAdmin(false)
    if (!id) return
    let live = true
    void fetch('/api/admin', { cache: 'no-store' })
      .then((r) => (r.ok ? (r.json() as Promise<{ isAdmin: boolean }>) : null))
      .then((me) => live && setAdmin(!!me?.isAdmin))
      .catch(() => {})
    return () => {
      live = false
    }
  }, [id])
  return isAdmin
}

const LOOK_ITEMS = (['plain', 'glass'] as const).map((l) => ({ value: l, label: LOOK_NAME[l] }))

export default function Settings() {
  const { user } = useAccount()
  const [renaming, setRenaming] = useState(false)
  const front = useContext(Front)
  // Behind it, the home screen's first scene, at rest.
  useScene('pool', true)
  useNav('/', front)
  return (
    <>
      {useGlass() ? <GlassSettings onRename={() => setRenaming(true)} /> : <PlainSettings onRename={() => setRenaming(true)} />}
      {user && <Rename open={renaming} name={user.name} onOpen={() => {}} onClose={() => setRenaming(false)} />}
    </>
  )
}

function PlainSettings({ onRename }: { onRename: () => void }) {
  const [settings, change] = useSettings()
  const { user } = useAccount()
  const isAdmin = useIsAdmin()
  const isInstalled = useInstalled()
  return (
    <div className="flex h-dvh flex-col bg-background">
      <div aria-hidden className="h-(--bar) shrink-0" />
      <main className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <div className="rise mx-auto w-full max-w-md pt-4 pr-[max(20px,env(safe-area-inset-right))] pb-[max(24px,env(safe-area-inset-bottom))] pl-[max(20px,env(safe-area-inset-left))]">
          <FieldGroup>
            <FieldSet>
              <FieldLegend>外观</FieldLegend>
              <Field orientation="horizontal">
                <FieldLabel htmlFor="settings-look">界面风格</FieldLabel>
                <Select items={LOOK_ITEMS} value={settings.look} onValueChange={(v) => v && change({ look: v as Look })}>
                  <SelectTrigger id="settings-look" className="w-28">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {LOOK_ITEMS.map((l) => (
                      <SelectItem key={l.value} value={l.value}>
                        {l.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            </FieldSet>
            <FieldSeparator />
            <FieldSet>
              <FieldLegend>声音</FieldLegend>
              <FieldGroup>
                <Field orientation="horizontal">
                  <FieldLabel htmlFor="settings-music">音乐</FieldLabel>
                  <PlainSwitch id="settings-music" checked={settings.music} onCheckedChange={(v) => change({ music: v })} />
                </Field>
                <Field orientation="horizontal">
                  <FieldLabel htmlFor="settings-effects">音效</FieldLabel>
                  <PlainSwitch id="settings-effects" checked={settings.effects} onCheckedChange={(v) => change({ effects: v })} />
                </Field>
              </FieldGroup>
            </FieldSet>
            {isInstalled && (
              <>
                <FieldSeparator />
                <FieldSet>
                  <FieldLegend>应用</FieldLegend>
                  <Field orientation="horizontal">
                    <Button variant="outline" onClick={() => void refresh()}>
                      刷新
                    </Button>
                  </Field>
                </FieldSet>
              </>
            )}
            <FieldSeparator />
            <FieldSet>
              <FieldLegend>账号</FieldLegend>
              {user === null && (
                <Field orientation="horizontal">
                  <Button data-nav onClick={() => askToSignIn('/settings/', () => {})}>
                    登录
                  </Button>
                </Field>
              )}
              {user && (
                <FieldGroup>
                  <Field orientation="horizontal">
                    <FieldContent>
                      <FieldLabel>用户名</FieldLabel>
                      <FieldDescription className="truncate">@{user.username}</FieldDescription>
                    </FieldContent>
                  </Field>
                  <Field orientation="horizontal" className="has-[>[data-slot=field-content]]:items-center">
                    <FieldContent>
                      <FieldLabel>昵称</FieldLabel>
                      <FieldDescription className="truncate">{user.name}</FieldDescription>
                    </FieldContent>
                    <Button variant="outline" data-nav onClick={onRename}>
                      修改
                    </Button>
                  </Field>
                  <Field orientation="horizontal">
                    <FieldContent>
                      <FieldLabel>总筹码</FieldLabel>
                      <FieldDescription className="truncate tabular-nums">{user.totalChips.toLocaleString('zh-CN')}</FieldDescription>
                    </FieldContent>
                  </Field>
                  {isAdmin && (
                    <Field orientation="horizontal">
                      <FieldLabel>管理后台</FieldLabel>
                      <Button variant="outline" data-nav onClick={() => go('/admin/')}>
                        打开
                      </Button>
                    </Field>
                  )}
                  <Field orientation="horizontal">
                    <Button variant="outline" data-nav onClick={() => void signOut()}>
                      退出登录
                    </Button>
                  </Field>
                </FieldGroup>
              )}
            </FieldSet>
          </FieldGroup>
        </div>
      </main>
    </div>
  )
}

function GlassSettings({ onRename }: { onRename: () => void }) {
  const [settings, change] = useSettings()
  const { user } = useAccount()
  const isAdmin = useIsAdmin()
  const isInstalled = useInstalled()
  return (
    <div className="relative isolate flex h-dvh flex-col overflow-hidden">
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 bg-[#040303]/70" />
      <div aria-hidden className="h-(--bar) shrink-0" />
      <main className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <div className="rise mx-auto flex w-full max-w-[560px] flex-col gap-6 pt-6 pr-[max(4vw,20px,env(safe-area-inset-right))] pb-[max(24px,env(safe-area-inset-bottom))] pl-[max(4vw,20px,env(safe-area-inset-left))]">
          <Group>
            <Row name="界面风格">
              <GlassSelect
                label="界面风格"
                className="!w-36 [&>:first-child]:sr-only"
                options={LOOK_ITEMS}
                value={settings.look}
                onValueChange={(v) => v && change({ look: v as Look })}
              />
            </Row>
          </Group>
          <Group>
            <Row name="音乐" label>
              <Switch label="" checked={settings.music} onChange={(v) => change({ music: v })} />
            </Row>
            <Row name="音效" label>
              <Switch label="" checked={settings.effects} onChange={(v) => change({ effects: v })} />
            </Row>
          </Group>
          {isInstalled && (
            <Group>
              <Row name="应用">
                <GlassButton size="lg" onClick={() => void refresh()}>
                  刷新
                </GlassButton>
              </Row>
            </Group>
          )}
          {user === null && (
            <Group>
              <Row name="账号">
                <GlassButton size="lg" data-nav onClick={() => askToSignIn('/settings/', () => {})}>
                  登录
                </GlassButton>
              </Row>
            </Group>
          )}
          {user && (
            <>
              <Group>
                <Row name="用户名">
                  <span className="max-w-[40vw] truncate pr-3 text-[16px] text-slate-400">@{user.username}</span>
                </Row>
                <Row name="昵称">
                  <span className="max-w-[40vw] truncate text-[16px] text-slate-400">{user.name}</span>
                  <GlassButton size="lg" data-nav onClick={onRename}>
                    修改
                  </GlassButton>
                </Row>
                <Row name="总筹码">
                  <span className="truncate text-[16px] text-slate-400 tabular-nums">{user.totalChips.toLocaleString('zh-CN')}</span>
                </Row>
                {isAdmin && (
                  <Row name="管理后台">
                    <GlassButton size="lg" data-nav onClick={() => go('/admin/')}>
                      打开
                    </GlassButton>
                  </Row>
                )}
              </Group>
              <GlassButton size="lg" data-nav className="w-full" onClick={() => void signOut()}>
                退出登录
              </GlassButton>
            </>
          )}
        </div>
      </main>
    </div>
  )
}
