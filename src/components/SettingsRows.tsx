import { type ReactNode, useState } from 'react'

import { signOut, useAccount } from '@/components/account'
import { GlassButton, Switch } from '@/components/kit'
import Rename from '@/components/Rename'
import { useSettings } from '@/components/useSettings'

// The rows a game's settings are made of (SettingsPanel.tsx), each its name and its control; and the settings every game
// shares, the sound and the account.

/** One row: its name at the leading edge, its control at the trailing one. */
export function SettingsRow({ name, children }: { name: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex min-h-12 items-center justify-between gap-4 text-[15px]">
      <span className="min-w-0 truncate">{name}</span>
      {children}
    </div>
  )
}

/** A row that is on or off, pressed anywhere along it. */
export function SettingsSwitch({ name, isOn, onChange }: { name: string; isOn: boolean; onChange: (isOn: boolean) => void }) {
  return (
    <label className="flex min-h-12 items-center justify-between gap-4 text-[15px]">
      {name}
      <Switch label={name} checked={isOn} onChange={onChange} />
    </label>
  )
}

export function SoundSettings({ hasMusic }: { hasMusic: boolean }) {
  const [settings, change] = useSettings()
  return (
    <div>
      {hasMusic && <SettingsSwitch name="音乐" isOn={settings.music} onChange={(music) => change({ music })} />}
      <SettingsSwitch name="音效" isOn={settings.effects} onChange={(effects) => change({ effects })} />
    </div>
  )
}

/** The account signed in: its username, which stays; its nickname, which may be changed; and the way out of it. */
export function AccountSettings() {
  const { user } = useAccount()
  const [isRenaming, setIsRenaming] = useState(false)
  if (!user) return null
  return (
    <div>
      <SettingsRow name="用户名">
        <span className="text-muted-foreground min-w-0 truncate">@{user.username}</span>
      </SettingsRow>
      <SettingsRow name="昵称">
        <span className="flex min-w-0 items-center gap-3">
          <span className="text-muted-foreground min-w-0 truncate">{user.name}</span>
          <GlassButton className="shrink-0" onClick={() => setIsRenaming(true)}>
            修改昵称
          </GlassButton>
        </span>
      </SettingsRow>
      <GlassButton className="mt-3 text-red-600 dark:text-red-400" onClick={() => void signOut()}>
        退出登录
      </GlassButton>
      {/* (In the dialog it is opened from, or a press on it would be one outside of that one, and close it.) */}
      <Rename open={isRenaming} name={user.name} onOpen={() => {}} onClose={() => setIsRenaming(false)} />
    </div>
  )
}
