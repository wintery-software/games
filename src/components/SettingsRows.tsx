import { type ReactNode, useId, useState } from 'react'
import { cn } from 'cn'

import { signOut, useAccount } from '@/components/account'
import { CHOSEN } from '@/components/accent'
import { GlassButton, GlassButtonGroup, GlassButtonGroupItem, GlassSelect, RangeSlider, Switch } from '@/components/kit'
import Rename from '@/components/Rename'
import { useSettings } from '@/components/useSettings'
import { localeNow, localesNow, t } from '@/i18n'
import { LOCALES } from '@/i18n/locales'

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

/** A row with one of a few to pick, all of them seen. */
export function SettingsChoice<K extends string>({ name, options, disabled, value, onChange }: { name: string; options: readonly { key: K; name: string }[]; disabled?: boolean; value: K; onChange: (value: K) => void }) {
  return (
    <SettingsRow name={name}>
      <GlassButtonGroup aria-label={name}>
        {options.map(({ key, name }) => (
          <GlassButtonGroupItem key={key} disabled={disabled} aria-pressed={key === value} className={cn('px-4', key === value && CHOSEN)} onClick={() => onChange(key)}>
            {name}
          </GlassButtonGroupItem>
        ))}
      </GlassButtonGroup>
    </SettingsRow>
  )
}

/** A row with one of many to pick, from a list that opens. */
export function SettingsSelect<K extends string>({ name, options, value, onChange }: { name: string; options: readonly { key: K; name: string }[]; value: K; onChange: (value: K) => void }) {
  return (
    <SettingsRow name={name}>
      {/* (The arrows are the list's own, not the panel's.) */}
      <span role="group" aria-label={name} onKeyDown={(e) => e.key.startsWith('Arrow') && e.stopPropagation()} className="shrink-0">
        <GlassSelect label={name} className="!w-44 gap-0 [&>:first-child]:sr-only" options={options.map(({ key, name }) => ({ value: key, label: name }))} value={value} onValueChange={(v) => v && onChange(v as K)} />
      </span>
    </SettingsRow>
  )
}

/** Rows that belong together, under a name, where a kind has more than one such group. */
export function SettingsGroup({ name, children }: { name: string; children: ReactNode }) {
  const id = useId()
  return (
    <section aria-labelledby={id} className="not-first:mt-6">
      <h3 id={id} className="text-[13px] leading-5 font-medium text-muted-foreground">
        {name}
      </h3>
      {children}
    </section>
  )
}

/** A row with how much of something, 0 to 100, dragged along it. */
export function SettingsSlider({ name, value, onChange }: { name: string; value: number; onChange: (value: number) => void }) {
  return (
    <SettingsRow name={name}>
      {/* (The arrows are the slider's own, not the panel's.) */}
      <span role="group" aria-label={name} onKeyDown={(e) => e.key.startsWith('Arrow') && e.stopPropagation()} className="flex max-w-80 flex-1 items-center gap-3 [&>:first-child]:!w-full">
        <RangeSlider label="" showValue={false} value={value} onChange={onChange} />
        <span className="w-8 shrink-0 text-right tabular-nums">{value}</span>
      </span>
    </SettingsRow>
  )
}

/** How loud; at 0, off, as the other games' switches have it: switched on again there, it is as loud as it goes. `children`: a game's own, under them. */
export function SoundSettings({ children }: { children?: ReactNode }) {
  const [settings, change] = useSettings()
  return (
    <div>
      <SettingsSlider name={t('shared.settings.effects')} value={settings.effects ? settings.effectsVolume : 0} onChange={(v) => change({ effects: v > 0, effectsVolume: v || 100 })} />
      <SettingsSlider name={t('shared.settings.music')} value={settings.music ? settings.musicVolume : 0} onChange={(v) => change({ music: v > 0, musicVolume: v || 100 })} />
      {children}
    </div>
  )
}

/** The language, of those the screen is written in, each by its own name. */
export function LanguageSettings() {
  const [, change] = useSettings()
  return <SettingsSelect name={t('shared.settings.language')} options={localesNow().map((key) => ({ key, name: LOCALES[key] }))} value={localeNow()} onChange={(locale) => change({ locale })} />
}

/** The account signed in: its username, which stays; its nickname, which may be changed; and the way out of it. */
export function AccountSettings() {
  const { user } = useAccount()
  const [isRenaming, setIsRenaming] = useState(false)
  if (!user) return null
  return (
    <div>
      <SettingsRow name={t('shared.account.username')}>
        <span className="min-w-0 truncate">@{user.username}</span>
      </SettingsRow>
      <SettingsRow name={t('shared.account.name')}>
        <span className="flex min-w-0 items-center gap-3">
          <span className="min-w-0 truncate">{user.name}</span>
          <GlassButton className="shrink-0" onClick={() => setIsRenaming(true)}>
            {t('shared.account.rename')}
          </GlassButton>
        </span>
      </SettingsRow>
      <GlassButton className="mt-3 text-destructive" onClick={() => void signOut()}>
        {t('shared.account.signOut')}
      </GlassButton>
      {/* (In the dialog it is opened from, or a press on it would be one outside of that one, and close it.) */}
      <Rename open={isRenaming} name={user.name} onOpen={() => {}} onClose={() => setIsRenaming(false)} />
    </div>
  )
}
