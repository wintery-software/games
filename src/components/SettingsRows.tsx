import { type ReactNode, useId, useState } from 'react'

import { signOut, useAccount } from '@/components/account'
import { GlassButton, Switch } from '@/components/kit'
import Rename from '@/components/Rename'
import { useSettings } from '@/components/useSettings'

// What a game's settings are laid out in, in a dialog: groups of rows, each its name and its control; and the groups
// every game shares, the sound and the account.

/** Rows that belong together, under their `name`. */
export function SettingsGroup({ name, children }: { name?: string; children: ReactNode }) {
  const id = useId()
  return (
    <div role="group" aria-labelledby={name && id}>
      {name && (
        <h3 id={id} className="text-muted-foreground text-[13px] font-medium">
          {name}
        </h3>
      )}
      {children}
    </div>
  )
}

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
    <>
      {hasMusic && <SettingsSwitch name="音乐" isOn={settings.music} onChange={(music) => change({ music })} />}
      <SettingsSwitch name="音效" isOn={settings.effects} onChange={(effects) => change({ effects })} />
    </>
  )
}

/** The account signed in: its name, to be changed, and the way out of it. */
export function AccountSettings() {
  const { user } = useAccount()
  const [isRenaming, setIsRenaming] = useState(false)
  if (!user) return null
  return (
    <>
      <SettingsRow name={user.name}>
        <span className="flex shrink-0 gap-2">
          <GlassButton onClick={() => setIsRenaming(true)}>修改昵称</GlassButton>
          <GlassButton className="text-red-600 dark:text-red-400" onClick={() => void signOut()}>
            退出登录
          </GlassButton>
        </span>
      </SettingsRow>
      {/* (In the dialog it is opened from, or a press on it would be one outside of that one, and close it.) */}
      <Rename open={isRenaming} name={user.name} onOpen={() => {}} onClose={() => setIsRenaming(false)} />
    </>
  )
}
